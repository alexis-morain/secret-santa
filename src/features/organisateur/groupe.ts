import type { Evenement } from '../../domain/evenement'
import type { Exclusion, Paire } from '../../domain/tirage'

/** Une paire tirée et le lien chiffré de son donneur. */
export interface PaireLien extends Paire {
  lien: string
}

export interface TirageFait {
  paires: PaireLien[]
  /** Donneurs dont le lien est parti (coché à la main ou au partage). */
  envoyes: string[]
}

/** Tout ce que l'organisateur a saisi, gardé dans son navigateur seulement. */
export interface Groupe {
  evenement: Evenement
  participants: string[]
  exclusions: Exclusion[]
  tirage: TirageFait | null
}

export const GROUPE_VIDE: Groupe = {
  evenement: { date: '', lieu: '', budget: '', notes: '' },
  participants: [],
  exclusions: [],
  tirage: null,
}

const CLE = 'secret-santa:groupe:v1'

/** Un groupe vide ne laisse aucune trace dans le navigateur. */
export function sauverGroupe(stockage: Storage, groupe: Groupe): void {
  if (JSON.stringify(groupe) === JSON.stringify(GROUPE_VIDE)) {
    effacerGroupe(stockage)
    return
  }
  try {
    stockage.setItem(CLE, JSON.stringify(groupe))
  } catch {
    // Stockage plein ou interdit (navigation privée) : l'appli marche, sans mémoire.
  }
}

export function effacerGroupe(stockage: Storage): void {
  try {
    stockage.removeItem(CLE)
  } catch {
    // Rien à effacer si le stockage est interdit.
  }
}

/** Le groupe sauvé, ou un groupe vide si rien n'est lisible. */
export function chargerGroupe(stockage: Storage): Groupe {
  try {
    const valeur: unknown = JSON.parse(stockage.getItem(CLE) ?? 'null')
    return estGroupe(valeur) ? valeur : GROUPE_VIDE
  } catch {
    return GROUPE_VIDE
  }
}

const estObjet = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null
const estTexte = (v: unknown): v is string => typeof v === 'string'
const estListe = <T>(v: unknown, estElement: (x: unknown) => x is T): v is T[] =>
  Array.isArray(v) && v.every(estElement)
const avecChamps =
  <T>(...champs: string[]) =>
  (v: unknown): v is T =>
    estObjet(v) && champs.every((c) => estTexte(v[c]))

const estEvenement = avecChamps<Evenement>('date', 'lieu', 'budget', 'notes')
const estExclusion = avecChamps<Exclusion>('de', 'pour')
const estPaireLien = avecChamps<PaireLien>('de', 'pour', 'lien')

function estTirage(v: unknown): v is TirageFait {
  return estObjet(v) && estListe(v.paires, estPaireLien) && estListe(v.envoyes, estTexte)
}

function estGroupe(v: unknown): v is Groupe {
  return (
    estObjet(v) &&
    estEvenement(v.evenement) &&
    estListe(v.participants, estTexte) &&
    estListe(v.exclusions, estExclusion) &&
    (v.tirage === null || estTirage(v.tirage))
  )
}
