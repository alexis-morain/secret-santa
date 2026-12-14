import { versBase64Url } from '../../src/crypto/base64url'
import { clientDiscordPour, composantsDiscord, type ClientDiscord } from './clients'
import { lireOptions } from './options'
import { langueDe, messagePartie, messagePrive, textesBot } from './textes'
import { nomPartie, type ActionBot, type EtatPartie, type LangueBot } from './types'

/**
 * Le bot Discord, par l'endpoint d'interactions HTTP (`POST /secretsanta/api/discord`, signature
 * Ed25519 déjà vérifiée). La réponse à l'interaction EST le message public ; les messages privés
 * passent par l'API REST (client injectable). Le jeu vit dans le Durable Object `Partie`.
 */

const MESSAGE = 4
const MISE_A_JOUR = 7
const SEUL_MOI = 64
const LIMITE_CONTENU = 1990

const objet = (v: unknown): Record<string, unknown> | null =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null

/** Verifie la signature Ed25519 d'une interaction (horodatage + corps brut), clé publique en hexadécimal. */
export async function signatureValide(
  clePublique: string,
  signature: string,
  horodatage: string,
  corps: string,
): Promise<boolean> {
  const octets = (h: string) =>
    /^([0-9a-fA-F]{2})+$/.test(h)
      ? Uint8Array.from(h.match(/../g) ?? [], (x) => parseInt(x, 16))
      : null
  const cle = octets(clePublique)
  const sig = octets(signature)
  if (!cle || cle.length !== 32 || !sig || sig.length !== 64) return false
  try {
    const importee = await crypto.subtle.importKey('raw', cle, { name: 'Ed25519' }, false, [
      'verify',
    ])
    return await crypto.subtle.verify(
      { name: 'Ed25519' },
      importee,
      sig,
      new TextEncoder().encode(horodatage + corps),
    )
  } catch {
    return false
  }
}

/** Le markdown d'un prénom ne doit pas casser le message ; les mentions sont coupées à part. */
const echapper = (t: string) => t.replace(/([\\*_~`|>])/g, '\\$1')

function rendre(etat: EtatPartie, id: string) {
  const m = messagePartie({
    ...etat,
    inscrits: etat.inscrits.map((i) => ({ ...i, nom: echapper(i.nom) })),
  })
  return {
    content: m.texte.slice(0, LIMITE_CONTENU),
    components: composantsDiscord(m.boutons, id),
    allowed_mentions: { parse: [] as string[] },
  }
}

const ephemere = (content: string) => ({
  type: MESSAGE,
  data: { content, flags: SEUL_MOI, allowed_mentions: { parse: [] as string[] } },
})

const identifiant = () => versBase64Url(crypto.getRandomValues(new Uint8Array(6)))

interface Auteur {
  id: string
  nom: string
}

function auteurDe(i: Record<string, unknown>): Auteur | null {
  const membre = objet(i.member)
  const u = objet(membre?.user) ?? objet(i.user)
  if (!u || typeof u.id !== 'string') return null
  const nom = [membre?.nick, u.global_name, u.username].find(
    (x) => typeof x === 'string' && x !== '',
  )
  return { id: u.id, nom: typeof nom === 'string' ? nom : '?' }
}

export class InteractionInvalide extends Error {}

export async function traiterDiscord(
  env: Env,
  interaction: unknown,
  client: ClientDiscord = clientDiscordPour(env),
): Promise<Record<string, unknown>> {
  const i = objet(interaction)
  if (!i || typeof i.type !== 'number') throw new InteractionInvalide()
  if (i.type === 1) return { type: 1 }
  const auteur = auteurDe(i)
  const canal = typeof i.channel_id === 'string' ? i.channel_id : null
  if (!auteur || !canal) throw new InteractionInvalide()
  const langue = langueDe(typeof i.locale === 'string' ? i.locale : undefined)
  if (i.type === 2) return commande(env, i, auteur, canal, langue)
  if (i.type === 3) return bouton(env, client, i, auteur, canal, langue)
  throw new InteractionInvalide()
}

async function commande(
  env: Env,
  i: Record<string, unknown>,
  auteur: Auteur,
  canal: string,
  langue: LangueBot,
) {
  const donnees = objet(i.data)
  if (donnees?.name !== 'secretsanta') throw new InteractionInvalide()
  const options = Array.isArray(donnees.options) ? donnees.options.map(objet) : []
  const valeur = (nom: string) => {
    const o = options.find((x) => x?.name === nom)
    return typeof o?.value === 'string' ? o.value : ''
  }
  const t = textesBot(langue)
  const lues = lireOptions(valeur('budget'), Date.now(), valeur('date') || undefined)
  if (lues.aide) return ephemere(t.aide)
  const id = identifiant()
  const partie = env.PARTIES.getByName(nomPartie('dc', canal, id))
  await partie.creer({
    plateforme: 'dc',
    chat: canal,
    id,
    organisateur: { id: auteur.id, nom: auteur.nom },
    budget: lues.budget,
    date: lues.date,
    langue,
  })
  const etat = await partie.etat()
  if (!etat) throw new Error('partie-non-creee')
  const rendu = rendre(etat, id)
  if (lues.dateRefusee)
    rendu.content = `${rendu.content}\n\n${t.dateRefusee}`.slice(0, LIMITE_CONTENU)
  return { type: MESSAGE, data: rendu }
}

const ACTIONS = /^ss:([A-Za-z0-9_-]{8}):([jqtar])$/

async function bouton(
  env: Env,
  client: ClientDiscord,
  i: Record<string, unknown>,
  auteur: Auteur,
  canal: string,
  langue: LangueBot,
) {
  const donnees = objet(i.data)
  const m = typeof donnees?.custom_id === 'string' ? ACTIONS.exec(donnees.custom_id) : null
  if (!m) throw new InteractionInvalide()
  const [, id = '', action = ''] = m
  const t = textesBot(langue)
  const partie = env.PARTIES.getByName(nomPartie('dc', canal, id))
  const avant = await partie.etat()
  if (!avant) return ephemere(t.partieFinie)
  const refus = (code: string) => {
    switch (code) {
      case 'interdit':
        return t.seulOrganisateur(avant.organisateur.nom)
      case 'tiree':
        return t.dejaTiree
      case 'complet':
        return t.complet
      case 'trop-peu':
        return t.trop_peu
      default:
        return t.partieFinie
    }
  }
  const maj = async () => {
    const e = await partie.etat()
    return { type: MISE_A_JOUR, data: rendre(e ?? avant, id) }
  }

  switch (action as ActionBot) {
    case 'j': {
      if (avant.etat === 'ouverte' && !avant.inscrits.some((x) => x.id === auteur.id)) {
        // Discord : on s'assure d'abord qu'on pourra lui écrire (messages privés ouverts).
        if (!(await client.envoyerMp(auteur.id, t.mpInscription))) return ephemere(t.dmImpossible)
      }
      const r = await partie.rejoindre({ id: auteur.id, nom: auteur.nom, langue })
      return r.ok ? maj() : ephemere(refus(r.code))
    }
    case 'q': {
      const r = await partie.quitter(auteur.id)
      return r.ok ? maj() : ephemere(refus(r.code))
    }
    case 'a': {
      const r = await partie.annuler(auteur.id)
      return r.ok ? maj() : ephemere(refus(r.code))
    }
    case 't': {
      if (avant.etat === 'tiree') return ephemere(t.dejaTiree)
      const r = await partie.tirer(auteur.id)
      if (!r.ok) return ephemere(refus(r.code))
      await envoyerPrives(env, client, partie, avant, r.envois)
      return maj()
    }
    case 'r': {
      const r = await partie.aRenvoyer(auteur.id)
      if (!r.ok) return ephemere(refus(r.code))
      await envoyerPrives(env, client, partie, avant, r.envois)
      return maj()
    }
  }
}

async function envoyerPrives(
  env: Env,
  client: ClientDiscord,
  partie: ReturnType<Env['PARTIES']['getByName']>,
  etat: EtatPartie,
  envois: { id: string; nom: string; langue: LangueBot; cible: string }[],
) {
  for (const e of envois) {
    const texte = messagePrive(e.langue, e.cible, etat.budget, etat.date, env.URL_PUBLIQUE)
    if (await client.envoyerMp(e.id, texte)) await partie.marquerEnvoye(e.id)
  }
}
