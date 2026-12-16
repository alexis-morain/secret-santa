import { Hono, type Context } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import type { ContentfulStatusCode } from 'hono/utils/http-status'
import { empreinteJeton, genererJeton } from '../src/crypto/groupe'
import { versBase64Url } from '../src/crypto/base64url'
import { empreinteAdresse, selDe } from './adresses'
import { egalEnTempsConstant } from './comparer'
import { verifierTurnstile } from './turnstile'
import {
  horodatageFrais,
  InteractionInvalide,
  signatureValide,
  traiterDiscord,
} from './bots/discord'
import { planifier } from './bots/taches'
import { traiterTelegram } from './bots/telegram'
import type { CodeEchec, Echec, Fil, Reglages } from './groupe'
import {
  BORNES,
  ErreurHttp,
  IDENTIFIANT_GROUPE,
  adresseMail,
  prenomPourMail,
  langueMail,
  IDENTIFIANT_TIRAGE,
  RANG_TIRAGE,
  IDENTIFIANT_PARTICIPANT,
  booleen,
  champChiffre,
  clePublique,
  cles,
  dateEvenement,
  entier,
  identifiantParticipant,
  jetonDe,
  jetonParticipant,
  lireObjet,
  objet,
} from './validation'

export { Groupe } from './groupe'
export { Adresses } from './adresses'
export { GardeBots } from './bots/garde'
export { Partie } from './bots/partie'
export { Tirage } from './tirage'

/**
 * API du mode « groupe », sous /secretsanta/api. Le Worker valide, hache les
 * jetons et route vers le Durable Object du groupe ; il ne lit aucun contenu
 * chiffré. Pas de CORS : l'appli et l'API sont sur la même origine, et
 * l'authentification passe par un en-tête Bearer, jamais par un cookie.
 */

const STATUT: Record<CodeEchec, ContentfulStatusCode> = {
  introuvable: 404,
  jeton: 401,
  existe: 409,
  complet: 409,
  'deja-tire': 409,
  'pas-tire': 409,
  termine: 410,
  'tirage-impossible': 422,
  'exclusion-inconnue': 422,
  'trop-d-exclusions': 400,
  'mail-deja-utilise': 409,
  'sans-rappel': 409,
  'envoi-impossible': 502,
  expire: 410,
  'deja-confirme': 409,
  'messagerie-desactivee': 403,
  'cle-manquante': 400,
  'cle-differente': 409,
  'fil-vide': 409,
  'fil-plein': 409,
  alarme: 500,
}

const app = new Hono<{ Bindings: Env }>().basePath('/secretsanta/api')

app.use('*', async (c, next) => {
  await next()
  c.header('Cache-Control', 'no-store')
  c.header('X-Content-Type-Options', 'nosniff')
  c.header('Referrer-Policy', 'no-referrer')
})

// 16 Ko partout, sauf la liste d'exclusions (jusqu'à 50 × 49 paires de ~68 octets) et la
// publication d'un tirage (jusqu'à 100 missions de 4 Ko).
const corpsExclusions = 180 * 1024
app.use('*', (c, suite) =>
  bodyLimit({
    maxSize: c.req.path.endsWith('/exclusions')
      ? corpsExclusions
      : c.req.path.endsWith('/tirages')
        ? BORNES.corpsTiragesOctets
        : BORNES.corpsOctets,
    onError: (ctx) => ctx.json({ erreur: 'trop-gros' }, 413),
  })(c, suite),
)

app.onError((e, c) => {
  if (e instanceof ErreurHttp) {
    if (e.statut === 429) c.header('Retry-After', '60')
    return c.json({ erreur: e.code, ...e.detail }, e.statut)
  }
  // Aucun détail : une erreur peut porter des données (adresse, texte) que les journaux ne doivent pas garder.
  console.error(JSON.stringify({ message: 'erreur-interne' }))
  return c.json({ erreur: 'interne' }, 500)
})

// Hors de l'API, le Worker ne répond de rien : le site garde ses propres réponses (404 comprises).
app.notFound((c) =>
  c.req.path.startsWith('/secretsanta/api/')
    ? c.json({ erreur: 'introuvable' }, 404)
    : c.env.ASSETS.fetch(c.req.raw),
)

type Contexte = Context<{ Bindings: Env }>

/** Refuse (429) au-delà de la limite du binding pour cette clé ; la fenêtre est de 60 s. */
async function limiter(c: Contexte, limite: RateLimit, cle: string): Promise<void> {
  // Jamais posé en production : seul `wrangler dev --var` coupe la limitation (e2e locaux).
  if (String(c.env.SANS_LIMITE_DEBIT) === '1') return
  const { success } = await limite.limit({ key: cle })
  if (!success) throw new ErreurHttp(429, 'trop-de-requetes')
}

const adresseDe = (c: Contexte) => c.req.header('CF-Connecting-IP') ?? 'inconnue'

/** Turnstile : le jeton du navigateur (en-tête `X-Turnstile`) doit être valide, sinon 403. */
const verifier = (c: Contexte) =>
  verifierTurnstile(c.env, c.req.header('X-Turnstile') ?? null, adresseDe(c))

/**
 * Au plus 3 mails de confirmation par adresse et par 24 h, tous groupes confondus : l'objet
 * central ne reçoit qu'une empreinte salée de l'adresse, jamais l'adresse.
 */
async function plafondConfirmations(c: Contexte, mail: string): Promise<void> {
  const empreinte = await empreinteAdresse(mail, selDe(c.env))
  if (!(await c.env.ADRESSES.getByName('central').autoriser(empreinte))) {
    throw new ErreurHttp(429, 'trop-de-confirmations')
  }
}

/** Le groupe nommé dans l'adresse ; un id mal formé est un groupe inconnu. */
function groupeDe(c: Contexte) {
  const id = c.req.param('groupe') ?? ''
  if (!IDENTIFIANT_GROUPE.test(id)) throw new ErreurHttp(404, 'introuvable')
  return c.env.GROUPES.getByName(id)
}

/** Empreinte du jeton de la requête ; 401 s'il manque ou n'a pas la forme d'un jeton. */
async function empreinteDe(c: Contexte): Promise<string> {
  const jeton = jetonDe(c)
  if (jeton === null) throw new ErreurHttp(401, 'jeton')
  return empreinteJeton(jeton)
}

/** Déballe le résultat d'un appel au groupe : succès, ou l'erreur HTTP qui correspond. */
function ouvrir<R extends { ok: boolean }>(r: R): Extract<R, { ok: true }> {
  if (r.ok) return r as Extract<R, { ok: true }>
  const { code, raison } = r as Extract<R, Echec>
  throw new ErreurHttp(STATUT[code], code, raison === undefined ? undefined : { raison })
}

const nouvelIdentifiant = (octets: number, hex: boolean) => {
  const alea = crypto.getRandomValues(new Uint8Array(octets))
  return hex ? [...alea].map((o) => o.toString(16).padStart(2, '0')).join('') : versBase64Url(alea)
}

// ---------- Bots ----------

/**
 * Webhook Telegram. L'en-tête secret (posé par `setWebhook`) est comparé en temps constant ; sans
 * jeton ni secret sur le Worker, 503. Telegram réessaie sur toute erreur ou lenteur : on répond tout
 * de suite 200, le travail part après (`waitUntil`), et un même `update_id` n'est traité qu'une fois.
 */
app.post('/telegram', async (c) => {
  const secret = c.env.TELEGRAM_WEBHOOK_SECRET
  if (!secret || !c.env.TELEGRAM_BOT_TOKEN) return c.json({ erreur: 'bot-non-configure' }, 503)
  const recu = c.req.header('X-Telegram-Bot-Api-Secret-Token') ?? ''
  if (!(await egalEnTempsConstant(recu, secret))) throw new ErreurHttp(401, 'signature')
  let update: unknown = null
  try {
    update = await c.req.json()
  } catch {
    return c.json({ ok: true })
  }
  const numero = (update as { update_id?: unknown } | null)?.update_id
  if (
    typeof numero === 'number' &&
    !(await c.env.GARDE_BOTS.getByName('central').nouveau(`tg:${numero}`))
  ) {
    return c.json({ ok: true })
  }
  planifier(c, traiterTelegram(c.env, update))
  return c.json({ ok: true })
})

/**
 * Endpoint d'interactions Discord : horodatage récent (5 min) et signature Ed25519 (en-têtes
 * `X-Signature-Ed25519` et `X-Signature-Timestamp`, corps brut) vérifiés avant toute lecture ; PING
 * répondu ; sans clé publique ni jeton sur le Worker, 503. Le travail lent part après la réponse.
 */
app.post('/discord', async (c) => {
  const cle: string = c.env.DISCORD_PUBLIC_KEY
  if (!cle || !c.env.DISCORD_BOT_TOKEN) return c.json({ erreur: 'bot-non-configure' }, 503)
  const corps = await c.req.text()
  const horodatage = c.req.header('X-Signature-Timestamp') ?? ''
  const ok =
    horodatageFrais(horodatage, Date.now()) &&
    (await signatureValide(cle, c.req.header('X-Signature-Ed25519') ?? '', horodatage, corps))
  if (!ok) throw new ErreurHttp(401, 'signature')
  let interaction: unknown
  try {
    interaction = JSON.parse(corps)
  } catch {
    throw new ErreurHttp(400, 'requete-invalide')
  }
  try {
    const { reponse, apres } = await traiterDiscord(c.env, interaction)
    if (apres) planifier(c, apres())
    return c.json(reponse)
  } catch (e) {
    if (e instanceof InteractionInvalide) throw new ErreurHttp(400, 'requete-invalide')
    throw e
  }
})

/** Clé publique du widget Turnstile et identifiants publics des bots (vars du Worker : changent sans reconstruire le site). */
app.get('/config', (c) => {
  // Un bot n'est annoncé que s'il peut répondre : nom ou identifiant ET jeton posés, sinon null.
  const telegram: string = c.env.TELEGRAM_BOT_TOKEN ? c.env.TELEGRAM_BOT_NOM : ''
  const discord: string =
    c.env.DISCORD_BOT_TOKEN && c.env.DISCORD_PUBLIC_KEY ? c.env.DISCORD_APPLICATION_ID : ''
  return c.json({
    turnstile: c.env.TURNSTILE_SITEKEY,
    telegram: telegram || null,
    discord: discord || null,
  })
})

// ---------- Création et inscription ----------

app.post('/groupes', async (c) => {
  await limiter(c, c.env.LIMITE_CREATION, adresseDe(c))
  await verifier(c)
  const corps = await lireObjet(c)
  cles(corps, ['evenement', 'reglages'], ['dateEvenement'])
  const reglagesBruts = objet(corps.reglages)
  cles(reglagesBruts, ['messagerie', 'maxParticipants'])
  const reglages: Reglages = {
    messagerie: booleen(reglagesBruts.messagerie),
    maxParticipants: entier(reglagesBruts.maxParticipants, 2, BORNES.participantsMax),
  }
  const evenement = champChiffre(corps.evenement, BORNES.chaineEvenement)
  const date =
    corps.dateEvenement === undefined ? null : dateEvenement(corps.dateEvenement, Date.now())

  const id = nouvelIdentifiant(16, false)
  const jeton = genererJeton()
  ouvrir(
    await c.env.GROUPES.getByName(id).creer({
      id,
      empreinteOrganisateur: await empreinteJeton(jeton),
      evenement,
      dateEvenement: date,
      reglages,
    }),
  )
  return c.json({ id, jetonOrganisateur: jeton }, 201)
})

app.post('/groupes/:groupe/participants', async (c) => {
  const groupe = groupeDe(c)
  await limiter(c, c.env.LIMITE_INSCRIPTION, `${c.req.param('groupe')}:${adresseDe(c)}`)
  await verifier(c)
  const corps = await lireObjet(c)
  cles(corps, ['prenom', 'clePublique'], ['idee', 'mail', 'langue', 'prenomMail'])
  const prenom = champChiffre(corps.prenom, BORNES.chainePrenom)
  const idee =
    corps.idee === undefined || corps.idee === null
      ? null
      : champChiffre(corps.idee, BORNES.chaineIdee)
  const cle = clePublique(corps.clePublique)
  // Facultative : gardée en clair seulement pour envoyer les rappels, effacée après le rappel de la veille (48 h si elle n'est pas confirmée).
  const mail = corps.mail === undefined ? null : adresseMail(corps.mail)
  const langue = corps.langue === undefined ? 'fr' : langueMail(corps.langue)
  const prenomMail = corps.prenomMail === undefined ? undefined : prenomPourMail(corps.prenomMail)
  if (mail !== null) {
    // Le groupe dit d'abord si l'adresse est acceptable (date, doublon), puis le plafond global compte.
    ouvrir(await groupe.pretPourMail(mail, null))
    await plafondConfirmations(c, mail)
  }

  const id = nouvelIdentifiant(12, true)
  const jeton = genererJeton()
  ouvrir(
    await groupe.rejoindre({
      id,
      empreinte: await empreinteJeton(jeton),
      prenom,
      idee,
      clePublique: cle,
      mail,
      langue,
      ...(prenomMail !== undefined && { prenomMail }),
    }),
  )
  return c.json({ participant: id, jeton }, 201)
})

// ---------- Lecture et idées ----------

app.get('/groupes/:groupe/ouverture', async (c) => {
  const r = ouvrir(await groupeDe(c).ouverture())
  return c.json({
    tire: r.tire,
    complet: r.complet,
    dateEvenement: r.dateEvenement,
    placeTardive: r.placeTardive,
  })
})

app.get('/groupes/:groupe', async (c) => {
  const groupe = groupeDe(c)
  const r = ouvrir(await groupe.etat(await empreinteDe(c)))
  return c.json(r.etat)
})

app.put('/groupes/:groupe/moi/idee', async (c) => {
  const groupe = groupeDe(c)
  const empreinte = await empreinteDe(c)
  const corps = await lireObjet(c)
  cles(corps, ['idee'])
  const idee = corps.idee === null ? null : champChiffre(corps.idee, BORNES.chaineIdee)
  ouvrir(await groupe.modifierIdee(empreinte, idee))
  return c.json({ ok: true })
})

// ---------- Infos de l'événement ----------

/** L'organisateur change les infos chiffrées de l'événement, et sa date : les rappels suivent. */
app.put('/groupes/:groupe/evenement', async (c) => {
  const groupe = groupeDe(c)
  const empreinte = await empreinteDe(c)
  const corps = await lireObjet(c)
  cles(corps, ['evenement'], ['dateEvenement'])
  const evenement = champChiffre(corps.evenement, BORNES.chaineEvenement)
  const date =
    corps.dateEvenement === undefined ? null : dateEvenement(corps.dateEvenement, Date.now())
  ouvrir(await groupe.modifierEvenement(empreinte, { evenement, dateEvenement: date }))
  return c.json({ ok: true })
})

// ---------- Rappels par mail ----------

/** Ajoute ou remplace l'adresse des rappels de son porteur (facultative, effacée après le rappel de la veille). */
app.put('/groupes/:groupe/moi/mail', async (c) => {
  const groupe = groupeDe(c)
  const empreinte = await empreinteDe(c)
  await limiter(c, c.env.LIMITE_MAIL, `${c.req.param('groupe')}:${adresseDe(c)}`)
  await verifier(c)
  const corps = await lireObjet(c)
  cles(corps, ['mail'], ['langue', 'prenomMail'])
  const mail = adresseMail(corps.mail)
  const langue = corps.langue === undefined ? 'fr' : langueMail(corps.langue)
  const prenom = corps.prenomMail === undefined ? undefined : prenomPourMail(corps.prenomMail)
  ouvrir(await groupe.pretPourMail(mail, empreinte))
  await plafondConfirmations(c, mail)
  ouvrir(
    await groupe.definirMail(empreinte, { mail, langue, ...(prenom !== undefined && { prenom }) }),
  )
  return c.json({ ok: true })
})

app.delete('/groupes/:groupe/moi/mail', async (c) => {
  const groupe = groupeDe(c)
  const empreinte = await empreinteDe(c)
  await limiter(c, c.env.LIMITE_MAIL, `${c.req.param('groupe')}:${adresseDe(c)}`)
  ouvrir(await groupe.definirMail(empreinte, { mail: null, langue: 'fr' }))
  return c.body(null, 204)
})

/**
 * Confirmation depuis le mail, sans jeton de connexion : le secret du mail suffit. En POST : un
 * aperçu de lien ne confirme rien. Au bout de 48 h, l'adresse n'est plus à confirmer.
 */
app.post('/groupes/:groupe/confirmations/:participant/:jeton', async (c) => {
  const groupe = groupeDe(c)
  const participant = c.req.param('participant')
  const jeton = c.req.param('jeton')
  if (!IDENTIFIANT_PARTICIPANT.test(participant) || !/^[A-Za-z0-9_-]{43}$/.test(jeton)) {
    throw new ErreurHttp(401, 'jeton')
  }
  await limiter(c, c.env.LIMITE_TIRAGE, `confirmation:${adresseDe(c)}`)
  ouvrir(await groupe.confirmerMail(participant, jeton))
  return c.body(null, 204)
})

/**
 * Désinscription depuis le mail, sans jeton de connexion : le secret du mail suffit. En POST
 * (le « un clic » des messageries) : un aperçu de lien ne désinscrit personne.
 */
app.post('/groupes/:groupe/rappels/:participant/:jeton', async (c) => {
  const groupe = groupeDe(c)
  const participant = c.req.param('participant')
  const jeton = c.req.param('jeton')
  if (!IDENTIFIANT_PARTICIPANT.test(participant) || !/^[A-Za-z0-9_-]{43}$/.test(jeton)) {
    throw new ErreurHttp(401, 'jeton')
  }
  await limiter(c, c.env.LIMITE_TIRAGE, `desabonnement:${adresseDe(c)}`)
  ouvrir(await groupe.desabonner(participant, jeton))
  return c.body(null, 204)
})

// ---------- Exclusions et tirage ----------

app.get('/groupes/:groupe/exclusions', async (c) => {
  const groupe = groupeDe(c)
  const r = ouvrir(await groupe.lireExclusions(await empreinteDe(c)))
  return c.json({ exclusions: r.exclusions })
})

app.post('/groupes/:groupe/exclusions', async (c) => {
  const groupe = groupeDe(c)
  const empreinte = await empreinteDe(c)
  const corps = await lireObjet(c)
  cles(corps, ['exclusions'])
  if (!Array.isArray(corps.exclusions) || corps.exclusions.length > BORNES.exclusionsMax) {
    throw new ErreurHttp(400, 'requete-invalide')
  }
  const exclusions = corps.exclusions.map((brute: unknown) => {
    const e = objet(brute)
    cles(e, ['de', 'pour'])
    const de = identifiantParticipant(e.de)
    const pour = identifiantParticipant(e.pour)
    if (de === pour) throw new ErreurHttp(400, 'requete-invalide')
    return { de, pour }
  })
  ouvrir(await groupe.definirExclusions(empreinte, exclusions))
  return c.json({ ok: true })
})

app.post('/groupes/:groupe/tirage', async (c) => {
  const groupe = groupeDe(c)
  ouvrir(await groupe.tirer(await empreinteDe(c), false))
  return c.json({ tire: true })
})

app.post('/groupes/:groupe/tirage/refaire', async (c) => {
  const groupe = groupeDe(c)
  ouvrir(await groupe.tirer(await empreinteDe(c), true))
  return c.json({ tire: true })
})

// Après le tirage, l'organisateur ouvre une place (ou la referme avec null) : la prochaine personne
// inscrite entre dans le tirage. `cede` ne nomme jamais personne : « moi » (l'organisateur cède sa
// propre cible, preuve par le jeton de son participant) ou « hasard » (le serveur tire à
// l'inscription). La réponse ne dit rien des paires.
app.post('/groupes/:groupe/place-tardive', async (c) => {
  const groupe = groupeDe(c)
  const empreinte = await empreinteDe(c)
  const corps = await lireObjet(c)
  cles(corps, ['cede'], ['jetonParticipant'])
  const { cede } = corps
  if (cede === 'moi') {
    const jetonP = jetonParticipant(corps.jetonParticipant)
    ouvrir(await groupe.ouvrirPlaceTardive(empreinte, 'moi', await empreinteJeton(jetonP)))
  } else if (cede === 'hasard' || cede === null) {
    if (corps.jetonParticipant !== undefined) throw new ErreurHttp(400, 'requete-invalide')
    ouvrir(await groupe.ouvrirPlaceTardive(empreinte, cede, null))
  } else {
    throw new ErreurHttp(400, 'requete-invalide')
  }
  return c.json({ ok: true })
})

app.get('/groupes/:groupe/moi/cible', async (c) => {
  const groupe = groupeDe(c)
  const r = ouvrir(await groupe.maCible(await empreinteDe(c)))
  return c.json({ cible: r.cible })
})

// ---------- Retrait d'un inscrit ----------

app.delete('/groupes/:groupe/participants/:id', async (c) => {
  const groupe = groupeDe(c)
  const id = c.req.param('id')
  if (!IDENTIFIANT_PARTICIPANT.test(id)) throw new ErreurHttp(404, 'introuvable')
  ouvrir(await groupe.retirer(await empreinteDe(c), id))
  return c.body(null, 204)
})

app.delete('/groupes/:groupe/moi', async (c) => {
  const groupe = groupeDe(c)
  ouvrir(await groupe.retirer(await empreinteDe(c), null))
  return c.body(null, 204)
})

// ---------- Liens courts (mode sans inscription) ----------

/** Publie les textes chiffrés d'un tirage : le serveur ne reçoit jamais les clés des liens. */
app.post('/tirages', async (c) => {
  await limiter(c, c.env.LIMITE_TIRAGE, adresseDe(c))
  await verifier(c)
  const corps = await lireObjet(c)
  cles(corps, ['missions'], ['dateEvenement'])
  if (
    !Array.isArray(corps.missions) ||
    corps.missions.length < 1 ||
    corps.missions.length > BORNES.missionsMax
  ) {
    throw new ErreurHttp(400, 'requete-invalide')
  }
  const missions = corps.missions.map((m: unknown) => champChiffre(m, BORNES.chaineMission))
  const date =
    corps.dateEvenement === undefined ? null : dateEvenement(corps.dateEvenement, Date.now())

  const jeton = genererJeton()
  const empreinte = await empreinteJeton(jeton)
  // 48 bits : le texte seul est inutile sans la clé du lien. Une collision est refaite.
  for (let essai = 0; essai < 3; essai++) {
    const id = nouvelIdentifiant(6, false)
    const r = await c.env.TIRAGES.getByName(id).creer({ empreinte, missions, dateEvenement: date })
    if (r.ok) return c.json({ id, jetonSuppression: jeton }, 201)
    if (r.code !== 'existe') ouvrir(r)
  }
  throw new ErreurHttp(500, 'interne')
})

app.get('/tirages/:id/:rang', async (c) => {
  const id = c.req.param('id')
  const rang = c.req.param('rang')
  if (!IDENTIFIANT_TIRAGE.test(id) || !RANG_TIRAGE.test(rang)) {
    throw new ErreurHttp(404, 'introuvable')
  }
  await limiter(c, c.env.LIMITE_LECTURE, adresseDe(c))
  const r = ouvrir(await c.env.TIRAGES.getByName(id).lire(parseInt(rang, 36)))
  return c.json({ mission: r.mission })
})

app.delete('/tirages/:id', async (c) => {
  const id = c.req.param('id')
  if (!IDENTIFIANT_TIRAGE.test(id)) throw new ErreurHttp(404, 'introuvable')
  // Même avec un mauvais jeton : on ne laisse pas essayer des jetons sans limite.
  await limiter(c, c.env.LIMITE_TIRAGE, `suppression:${adresseDe(c)}`)
  ouvrir(await c.env.TIRAGES.getByName(id).effacer(await empreinteDe(c)))
  return c.body(null, 204)
})

/**
 * Une personne arrive après le tirage : remplace le texte de A et en range un nouveau. Le serveur
 * ne sait toujours rien des paires, il ne voit que deux textes chiffrés et un rang.
 */
app.post('/tirages/:id/ajout', async (c) => {
  const id = c.req.param('id')
  if (!IDENTIFIANT_TIRAGE.test(id)) throw new ErreurHttp(404, 'introuvable')
  await limiter(c, c.env.LIMITE_TIRAGE, `ajout:${adresseDe(c)}`)
  const empreinte = await empreinteDe(c)
  const corps = await lireObjet(c)
  cles(corps, ['rang', 'remplace', 'nouvelle'])
  const rang = entier(corps.rang, 0, 1295)
  const remplace = champChiffre(corps.remplace, BORNES.chaineMission)
  const nouvelle = champChiffre(corps.nouvelle, BORNES.chaineMission)
  const r = ouvrir(await c.env.TIRAGES.getByName(id).ajouter(empreinte, rang, remplace, nouvelle))
  return c.json({ rang: r.rang })
})

// ---------- Messagerie ----------

function fil(valeur: unknown): Fil {
  if (valeur === 'donne' || valeur === 'recu') return valeur
  throw new ErreurHttp(400, 'requete-invalide')
}

app.post('/groupes/:groupe/messages', async (c) => {
  const groupe = groupeDe(c)
  await limiter(c, c.env.LIMITE_MESSAGE, `${c.req.param('groupe')}:${adresseDe(c)}`)
  const empreinte = await empreinteDe(c)
  const corps = await lireObjet(c)
  cles(corps, ['fil', 'contenu'], ['cleSanta'])
  const choix = fil(corps.fil)
  // Seul le Santa fournit sa clé éphémère : la cible la lit dans le fil.
  if (choix === 'recu' && corps.cleSanta !== undefined)
    throw new ErreurHttp(400, 'requete-invalide')
  const cleSanta = corps.cleSanta === undefined ? null : clePublique(corps.cleSanta)
  const contenu = champChiffre(corps.contenu, BORNES.chaineMessage)
  const r = ouvrir(await groupe.ecrireMessage(empreinte, { fil: choix, cleSanta, contenu }))
  return c.json({ n: r.n }, 201)
})

app.get('/groupes/:groupe/messages', async (c) => {
  const groupe = groupeDe(c)
  const empreinte = await empreinteDe(c)
  const choix = fil(c.req.query('fil'))
  const apresBrut = c.req.query('apres') ?? '0'
  if (!/^\d{1,9}$/.test(apresBrut)) throw new ErreurHttp(400, 'requete-invalide')
  const r = ouvrir(await groupe.lireMessages(empreinte, choix, Number(apresBrut)))
  return c.json({ cleSanta: r.cleSanta, messages: r.messages })
})

// ---------- Effacement ----------

app.delete('/groupes/:groupe', async (c) => {
  const groupe = groupeDe(c)
  ouvrir(await groupe.effacer(await empreinteDe(c)))
  return c.body(null, 204)
})

// Le MCP vit hors de /api : son chemin passe d'abord, tout le reste est l'API (ou les assets).
// Son code (SDK, zod) n'est chargé qu'au premier appel : il ne pèse pas sur le reste.
const CHEMIN_MCP = '/secretsanta/mcp'

/** Jamais posé en production : seul `wrangler dev --var` coupe la limitation (e2e locaux). */
const limiteurs = (env: Env) => {
  const coupee = String(env.SANS_LIMITE_DEBIT) === '1'
  return {
    appel: async (ip: string) => coupee || (await env.LIMITE_MCP.limit({ key: ip })).success,
    // Même plafond que la création sur le site (10 par minute), compté à part : clé préfixée.
    creation: async (ip: string) =>
      coupee || (await env.LIMITE_CREATION.limit({ key: `mcp:${ip}` })).success,
  }
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    if (new URL(request.url).pathname === CHEMIN_MCP) {
      const { repondreMcp } = await import('./mcp/route')
      return repondreMcp(request, env, limiteurs(env))
    }
    return app.fetch(request, env, ctx)
  },
} satisfies ExportedHandler<Env>
