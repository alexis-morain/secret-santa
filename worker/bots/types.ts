/** Ce que partagent les bots Telegram et Discord : une partie de Secret Santa dans un salon. */

export type Plateforme = 'tg' | 'dc'
export type LangueBot = 'fr' | 'en'

/** Une action d'un bouton : je participe, je me retire, tirer, annuler, renvoyer. */
export type ActionBot = 'j' | 'q' | 't' | 'a' | 'r'

export interface BoutonBot {
  action: ActionBot
  libelle: string
  style: 'principal' | 'secondaire' | 'danger'
}

export interface MessageBot {
  texte: string
  boutons: BoutonBot[][]
}

export interface InscritBot {
  id: string
  nom: string
  langue: LangueBot
  /** Son message privé est parti (après le tirage). */
  envoye: boolean
  /** Pourquoi il n'est pas parti : messages privés fermés, ou erreur d'envoi. */
  echec: RaisonEchec | null
}

export type RaisonEchec = 'ferme' | 'erreur'

export interface EtatPartie {
  id: string
  plateforme: Plateforme
  chat: string
  organisateur: { id: string; nom: string }
  budget: string | null
  /** AAAA-MM-JJ */
  date: string | null
  langue: LangueBot
  etat: 'ouverte' | 'tiree' | 'annulee'
  inscrits: InscritBot[]
  messageRef: string | null
  /** Telegram : le sujet (topic) du groupe où la partie a été lancée. */
  fil: string | null
  /** Telegram : le message « qui doit ouvrir le bot », édité plutôt que répété. */
  avisRef: string | null
}

/** Ce qu'il faut écrire en privé à un inscrit après le tirage. */
export interface EnvoiPrive {
  id: string
  nom: string
  langue: LangueBot
  cible: string
}

export type CodePartie =
  | 'introuvable'
  | 'existe'
  | 'tiree'
  | 'annulee'
  | 'complet'
  | 'interdit'
  | 'trop-peu'
  | 'pas-tiree'
  | 'tirage-impossible'

export type ResultatPartie<T = object> = ({ ok: true } & T) | { ok: false; code: CodePartie }

/** Le nom du Durable Object d'une partie : plateforme, salon, identifiant court. */
export const nomPartie = (plateforme: Plateforme, chat: string, id: string) =>
  `${plateforme}:${chat}:${id}`

export const MAX_INSCRITS = 50
export const MIN_INSCRITS = 3

/** Qui peut tirer, annuler et renvoyer : celui qui a lancé, ou un administrateur du salon. */
export interface Droit {
  par: string
  admin: boolean
}

/** Le lien d'ouverture du bot en privé (Telegram) : porte la partie, sans état à garder. */
export const chargeStart = (id: string, chat: string) =>
  `${id}${chat.startsWith('-') ? 'm' : 'p'}${Number(chat.replace('-', '')).toString(36)}`

export function lireChargeStart(charge: string): { id: string; chat: string } | null {
  const m = /^([A-Za-z0-9_-]{8})([mp])([0-9a-z]{1,14})$/.exec(charge)
  if (!m) return null
  const n = parseInt(m[3] ?? '', 36)
  if (!Number.isSafeInteger(n)) return null
  return { id: m[1] ?? '', chat: `${m[2] === 'm' ? '-' : ''}${n}` }
}
