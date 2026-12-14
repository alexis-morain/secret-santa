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
}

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
