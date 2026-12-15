import { versBase64Url } from '../../src/crypto/base64url'
import { clientTelegramPour, type ClientTelegram } from './clients'
import { enParallele, executer, lireAction, valider, type Acteur, type Transport } from './commun'
import { lireOptions } from './options'
import { langueDe, messagePartie, textesBot } from './textes'
import { chargeStart, lireChargeStart, nomPartie, type EtatPartie } from './types'

/**
 * Le bot Telegram, appelé par le webhook (`POST /secretsanta/api/telegram`, déjà authentifié par
 * l'en-tête secret et dédupliqué sur `update_id`). Pur Telegram : le jeu vit dans `Partie`, ce que
 * Telegram et Discord partagent dans `commun.ts`.
 */

const PARTIES_PAR_HEURE = 5
const HEURE = 3_600_000

interface Utilisateur {
  id: number
  first_name?: string
  last_name?: string
  username?: string
  language_code?: string
}

const objet = (v: unknown): Record<string, unknown> | null =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null

const chaine = (v: unknown) => (typeof v === 'string' ? v : undefined)

const utilisateur = (v: unknown): Utilisateur | null => {
  const o = objet(v)
  if (!o || typeof o.id !== 'number') return null
  const prenom = chaine(o.first_name)
  const nom = chaine(o.last_name)
  const pseudo = chaine(o.username)
  const langue = chaine(o.language_code)
  return {
    id: o.id,
    ...(prenom !== undefined && { first_name: prenom }),
    ...(nom !== undefined && { last_name: nom }),
    ...(pseudo !== undefined && { username: pseudo }),
    ...(langue !== undefined && { language_code: langue }),
  }
}

/**
 * Prénom ; si un homonyme est déjà inscrit, prénom et initiale du nom, puis prénom et @pseudo.
 * Sans prénom : @pseudo. Sans rien : le Durable Object dit « Participant n ».
 */
export function nomsTelegram(u: Utilisateur): string[] {
  const prenom = (u.first_name ?? '').trim()
  const pseudo = u.username ? `@${u.username}` : ''
  if (prenom === '') return pseudo ? [pseudo] : []
  const initiale = (u.last_name ?? '').trim().slice(0, 1)
  return [
    prenom,
    ...(initiale ? [`${prenom} ${initiale}.`] : []),
    ...(pseudo ? [`${prenom} (${pseudo})`] : []),
  ]
}

const identifiant = () => versBase64Url(crypto.getRandomValues(new Uint8Array(6)))

const lienBot = (env: Env, etat: Pick<EtatPartie, 'id' | 'chat'>) => {
  const bot: string = env.TELEGRAM_BOT_NOM
  return bot ? `https://t.me/${bot}?start=${chargeStart(etat.id, etat.chat)}` : null
}

export async function traiterTelegram(
  env: Env,
  update: unknown,
  client: ClientTelegram = clientTelegramPour(env),
) {
  const u = objet(update)
  if (!u) return
  const callback = objet(u.callback_query)
  if (callback) return traiterBouton(env, client, callback)
  const message = objet(u.message)
  if (message) return traiterMessage(env, client, message)
}

async function traiterMessage(env: Env, client: ClientTelegram, message: Record<string, unknown>) {
  const chat = objet(message.chat)
  const de = utilisateur(message.from)
  if (!chat || typeof chat.id !== 'number' || typeof chat.type !== 'string' || !de) return
  if (typeof message.text !== 'string') return
  const commande = /^\/([A-Za-z_]+)(?:@(\w+))?(?:\s+([\s\S]*))?$/.exec(message.text.trim())
  if (!commande) return
  const [, nom = '', cible, arguments_ = ''] = commande
  const bot: string = env.TELEGRAM_BOT_NOM
  if (cible && bot && cible.toLowerCase() !== bot.toLowerCase()) return
  const langue = langueDe(de.language_code)
  const t = textesBot(langue)
  const salon = String(chat.id)
  const fil =
    typeof message.message_thread_id === 'number' ? String(message.message_thread_id) : null
  const prive = chat.type === 'private'
  const commandeNom = nom.toLowerCase()

  if (commandeNom === 'help' || commandeNom === 'aide') {
    await client.envoyer(salon, t.aide, { fil })
    return
  }
  if (commandeNom === 'start' && prive) {
    await accueillir(env, client, salon, arguments_.trim(), langue)
    return
  }
  if (commandeNom !== 'secretsanta') return
  if (prive) {
    await client.envoyer(salon, t.dansUnGroupe)
    return
  }
  const options = lireOptions(arguments_, Date.now())
  if (options.aide) {
    await client.envoyer(salon, t.aide, { fil })
    return
  }
  const garde = env.GARDE_BOTS.getByName('central')
  if (!(await garde.autoriserCreation(`tg:${de.id}`, PARTIES_PAR_HEURE, HEURE))) {
    await client.envoyer(salon, t.limite, { fil })
    return
  }
  const langueMessage = options.langue ?? langue
  const id = identifiant()
  const partie = env.PARTIES.getByName(nomPartie('tg', salon, id))
  await partie.creer({
    plateforme: 'tg',
    chat: salon,
    id,
    organisateur: { id: String(de.id), nom: nomsTelegram(de)[0] ?? '?' },
    budget: options.budget,
    date: options.date,
    langue: langueMessage,
    fil,
  })
  const etat = await partie.etat()
  if (!etat) throw new Error('partie-non-creee')
  const m = messagePartie(etat, { lienBot: lienBot(env, etat) })
  const envoye = await client.envoyer(salon, m.texte, { boutons: m.boutons, partie: id, fil })
  if (envoye.ok && envoye.messageId !== undefined)
    await partie.definirMessage(String(envoye.messageId))
  if (options.dateRefusee)
    await client.envoyer(salon, textesBot(langueMessage).dateRefusee, { fil })
}

/** `/start` en privé : explique ; avec la charge du lien du groupe, confirme seulement si la partie existe. */
async function accueillir(
  env: Env,
  client: ClientTelegram,
  salon: string,
  charge: string,
  langue: 'fr' | 'en',
) {
  const t = textesBot(langue)
  if (charge === '') return void (await client.envoyer(salon, t.bienvenue))
  const lue = lireChargeStart(charge)
  const etat = lue ? await env.PARTIES.getByName(nomPartie('tg', lue.chat, lue.id)).etat() : null
  if (!etat || etat.etat !== 'ouverte') {
    await client.envoyer(salon, `${t.partieIntrouvable}\n\n${t.bienvenue}`)
    return
  }
  await client.envoyer(salon, t.okPartie(etat.organisateur.nom))
}

async function traiterBouton(env: Env, client: ClientTelegram, cb: Record<string, unknown>) {
  const idCb = typeof cb.id === 'string' ? cb.id : ''
  const de = utilisateur(cb.from)
  const message = objet(cb.message)
  const chat = objet(message?.chat)
  const lue = lireAction(cb.data)
  if (!idCb || !de || !lue || !message || !chat || typeof chat.id !== 'number') return
  if (typeof message.message_id !== 'number') return
  const langue = langueDe(de.language_code)
  const t = textesBot(langue)
  const salon = String(chat.id)
  const messageId = String(message.message_id)
  const partie = env.PARTIES.getByName(nomPartie('tg', salon, lue.id))
  const repondre = (texte?: string, alerte = false) => client.repondreCallback(idCb, texte, alerte)

  const avant = await partie.etat()
  if (!avant) return repondre(t.partieFinie, true)

  const acteur: Acteur = {
    id: String(de.id),
    noms: nomsTelegram(de),
    langue,
    admin: () => client.estAdmin(salon, String(de.id)),
  }
  const transport: Transport = {
    plateforme: 'tg',
    envoyerPrive: (id, texte) => client.envoyer(id, texte),
    verifier: async (ids) => {
      const rep = await enParallele(ids, 5, async (i) => [i, await client.acces(i)] as const)
      return new Map(rep)
    },
  }
  const rafraichir = async () => {
    const e = await partie.etat()
    if (!e) return
    const rendu = messagePartie(e, { lienBot: lienBot(env, e) })
    await client.editer(salon, messageId, rendu.texte, rendu.boutons, lue.id)
  }

  const { refus, admin } = await valider(lue.action, avant, acteur)
  if (refus) return repondre(refus, true)
  const issue = await executer(env, partie, avant, lue.action, acteur, admin, transport)
  if (issue.type === 'refus') return repondre(issue.texte, true)
  if (issue.type === 'avis') {
    await repondre(issue.attente ? t.attente : undefined, issue.attente)
    if (issue.attente) return
    // Un seul message « qui doit ouvrir le bot », édité à chaque nouvel appui sur « Tirer ».
    const texte = t.manquants(issue.manquants.join(', '), lienBot(env, avant))
    if (avant.avisRef) {
      await client.editer(salon, avant.avisRef, texte, [], lue.id)
    } else {
      const r = await client.envoyer(salon, texte, { fil: avant.fil })
      if (r.ok && r.messageId !== undefined) await partie.definirAvis(String(r.messageId))
    }
    return
  }
  await repondre(issue.toast)
  if (lue.action === 't' && avant.avisRef) {
    await client.editer(salon, avant.avisRef, t.avisResolu, [], lue.id)
  }
  return rafraichir()
}
