import { versBase64Url } from '../../src/crypto/base64url'
import { clientTelegramPour, type ClientTelegram } from './clients'
import { lireOptions } from './options'
import { langueDe, messagePartie, messagePrive, textesBot } from './textes'
import { nomPartie, type ActionBot, type EtatPartie, type LangueBot } from './types'

/**
 * Le bot Telegram, appelé par le webhook (`POST /secretsanta/api/telegram`, déjà authentifié par
 * l'en-tête secret). Pur Telegram : le jeu vit dans le Durable Object `Partie`.
 */

interface Utilisateur {
  id: number
  first_name?: string
  username?: string
  language_code?: string
}

const objet = (v: unknown): Record<string, unknown> | null =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null

const utilisateur = (v: unknown): Utilisateur | null => {
  const o = objet(v)
  if (!o || typeof o.id !== 'number') return null
  return {
    id: o.id,
    ...(typeof o.first_name === 'string' && { first_name: o.first_name }),
    ...(typeof o.username === 'string' && { username: o.username }),
    ...(typeof o.language_code === 'string' && { language_code: o.language_code }),
  }
}

const prenomDe = (u: Utilisateur) => u.first_name || u.username || '?'
const identifiant = (octets = 6) => versBase64Url(crypto.getRandomValues(new Uint8Array(octets)))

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

  if (nom.toLowerCase() === 'start' && chat.type === 'private') {
    await client.envoyer(salon, arguments_.trim() ? t.ok : t.bienvenue)
    return
  }
  if (nom.toLowerCase() !== 'secretsanta') return
  if (chat.type === 'private') {
    await client.envoyer(salon, t.dansUnGroupe)
    return
  }
  const options = lireOptions(arguments_, Date.now())
  if (options.aide) {
    await client.envoyer(salon, t.aide)
    return
  }
  const id = identifiant()
  const partie = env.PARTIES.getByName(nomPartie('tg', salon, id))
  await partie.creer({
    plateforme: 'tg',
    chat: salon,
    id,
    organisateur: { id: String(de.id), nom: prenomDe(de) },
    budget: options.budget,
    date: options.date,
    langue,
  })
  const etat = await partie.etat()
  if (!etat) throw new Error('partie-non-creee')
  const m = messagePartie(etat)
  const envoye = await client.envoyer(salon, m.texte, m.boutons, id)
  if (envoye.messageId !== undefined) await partie.definirMessage(String(envoye.messageId))
  if (options.dateRefusee) await client.envoyer(salon, t.dateRefusee)
}

const ACTIONS = /^ss:([A-Za-z0-9_-]{8}):([jqtar])$/

async function traiterBouton(env: Env, client: ClientTelegram, cb: Record<string, unknown>) {
  const idCb = typeof cb.id === 'string' ? cb.id : ''
  const de = utilisateur(cb.from)
  const message = objet(cb.message)
  const chat = objet(message?.chat)
  const m = typeof cb.data === 'string' ? ACTIONS.exec(cb.data) : null
  if (!idCb || !de || !m || !message || !chat || typeof chat.id !== 'number') return
  if (typeof message.message_id !== 'number') return
  const [, id = '', action = ''] = m
  const langue = langueDe(de.language_code)
  const t = textesBot(langue)
  const salon = String(chat.id)
  const messageId = String(message.message_id)
  const partie = env.PARTIES.getByName(nomPartie('tg', salon, id))
  const repondre = (texte?: string, alerte = false) => client.repondreCallback(idCb, texte, alerte)
  const rafraichir = async () => {
    const e = await partie.etat()
    if (!e) return
    const rendu = messagePartie(e)
    await client.editer(salon, messageId, rendu.texte, rendu.boutons, id)
  }

  const avant = await partie.etat()
  if (!avant) return repondre(t.partieFinie, true)
  const moi = String(de.id)
  const refuse = (code: string): string | undefined => {
    switch (code) {
      case 'interdit':
        return t.seulOrganisateur(avant.organisateur.nom)
      case 'tiree':
        return t.dejaTiree
      case 'annulee':
      case 'introuvable':
        return t.partieFinie
      case 'complet':
        return t.complet
      case 'trop-peu':
        return t.trop_peu
      default:
        return t.partieFinie
    }
  }

  switch (action as ActionBot) {
    case 'j': {
      const r = await partie.rejoindre({ id: moi, nom: prenomDe(de), langue })
      if (!r.ok) return repondre(refuse(r.code), true)
      await repondre(t.inscritOk)
      return rafraichir()
    }
    case 'q': {
      const r = await partie.quitter(moi)
      if (!r.ok) return repondre(refuse(r.code), true)
      await repondre(t.retire)
      return rafraichir()
    }
    case 'a': {
      const r = await partie.annuler(moi)
      if (!r.ok) return repondre(refuse(r.code), true)
      await repondre()
      return rafraichir()
    }
    case 't':
      return tirerEtEnvoyer(env, client, partie, avant, moi, id, repondre, refuse, rafraichir)
    case 'r': {
      const r = await partie.aRenvoyer(moi)
      if (!r.ok) return repondre(refuse(r.code), true)
      await repondre()
      await envoyerPrives(env, client, partie, avant, r.envois)
      return rafraichir()
    }
  }
}

type Partie = ReturnType<Env['PARTIES']['getByName']>

async function envoyerPrives(
  env: Env,
  client: ClientTelegram,
  partie: Partie,
  etat: EtatPartie,
  envois: { id: string; nom: string; langue: LangueBot; cible: string }[],
) {
  for (const e of envois) {
    const texte = messagePrive(e.langue, e.cible, etat.budget, etat.date, env.URL_PUBLIQUE)
    if ((await client.envoyer(e.id, texte)).ok) await partie.marquerEnvoye(e.id)
  }
}

async function tirerEtEnvoyer(
  env: Env,
  client: ClientTelegram,
  partie: Partie,
  avant: EtatPartie,
  moi: string,
  id: string,
  repondre: (texte?: string, alerte?: boolean) => Promise<void>,
  refuse: (code: string) => string | undefined,
  rafraichir: () => Promise<void>,
) {
  const t = textesBot(avant.langue)
  if (avant.etat === 'tiree') return repondre(t.dejaTiree, true)
  if (avant.organisateur.id !== moi) return repondre(refuse('interdit'), true)
  if (avant.inscrits.length < 3) return repondre(t.trop_peu, true)
  // Telegram : le bot n'écrit qu'à ceux qui ont ouvert le bot en privé. On le vérifie avant de tirer.
  const injoignables: string[] = []
  for (const i of avant.inscrits) {
    if (!(await client.peutEcrire(i.id))) injoignables.push(i.nom)
  }
  if (injoignables.length > 0) {
    await repondre(t.manquants(injoignables.join(', '), null), true)
    const bot: string = env.TELEGRAM_BOT_NOM
    const lien = bot ? `https://t.me/${bot}?start=${id}` : null
    await client.envoyer(avant.chat, t.manquants(injoignables.join(', '), lien))
    return
  }
  const r = await partie.tirer(moi)
  if (!r.ok) return repondre(refuse(r.code), true)
  await repondre()
  await envoyerPrives(env, client, partie, avant, r.envois)
  return rafraichir()
}
