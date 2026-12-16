import type { Evenement } from '../../domain/evenement'
import type { Exclusion, Paire } from '../../domain/tirage'
import { cleNom } from '../../domain/noms'
import type { TiragePasse } from '../../crypto/empreintes'

/** Une paire tirée, le lien chiffré de son donneur, et l'idée pour la cible figée au tirage. */
export interface PaireLien extends Paire {
  lien: string
  envie?: string
}

export interface TirageFait {
  paires: PaireLien[]
  /** Donneurs dont le lien est parti (coché à la main ou au partage natif). */
  envoyes: string[]
  /** Mode soirée : donneurs qui ont déjà vu leur cible sur le téléphone. */
  vus: string[]
  /** Donneurs dont la cible a changé après le tirage (quelqu'un est arrivé) : à prévenir. */
  changes?: string[]
  /** Mode soirée en cours : un rechargement y revient au lieu d'afficher les liens. */
  soiree: boolean
  /** Liens courts : id du tirage gardé par le serveur, jeton pour l'effacer, et date (ms) de son effacement automatique. */
  serveur?: { id: string; jeton: string; expire: number }
  /** Les liens sont les liens longs « #1. » : le serveur était injoignable ou occupé, ou a refusé le tirage. */
  repli?: 'injoignable' | 'refuse'
}

export function marquerVu(tirage: TirageFait, nom: string): TirageFait {
  return tirage.vus.includes(nom) ? tirage : { ...tirage, vus: [...tirage.vus, nom] }
}

/** Tout ce que l'organisateur a saisi, gardé dans son navigateur seulement. */
export interface Groupe {
  evenement: Evenement
  participants: string[]
  exclusions: Exclusion[]
  tirage: TirageFait | null
  /** Tirages des années passées, repris d'un fichier (empreintes seulement). */
  passes: TiragePasse[]
  /** Ne pas retomber sur une paire de l'an dernier. */
  eviterPasses: boolean
  /** Idées de cadeaux par participant, transmises dans le lien de qui le tire. */
  envies: IdeeCadeau[]
}

export interface IdeeCadeau {
  pour: string
  texte: string
}

/** L'idée pour un participant, ou chaîne vide. */
export function envieDe(envies: readonly IdeeCadeau[], nom: string): string {
  return envies.find((e) => cleNom(e.pour) === cleNom(nom))?.texte ?? ''
}

/** Remplace l'idée d'un participant ; une idée vide disparaît. */
export function avecEnvie(
  envies: readonly IdeeCadeau[],
  pour: string,
  texte: string,
): IdeeCadeau[] {
  const autres = envies.filter((e) => cleNom(e.pour) !== cleNom(pour))
  return texte.trim() ? [...autres, { pour, texte }] : autres
}

export const GROUPE_VIDE: Groupe = {
  evenement: { date: '', lieu: '', budget: '', notes: '' },
  participants: [],
  exclusions: [],
  tirage: null,
  passes: [],
  eviterPasses: false,
  envies: [],
}

export const CLE_GROUPE = 'secret-santa:groupe:v1'

export function estVide(groupe: Groupe): boolean {
  return JSON.stringify(groupe) === JSON.stringify(GROUPE_VIDE)
}

/**
 * Un groupe vide ne laisse aucune trace dans le navigateur.
 * false si le navigateur refuse de garder le groupe (stockage plein ou interdit).
 */
export function sauverGroupe(stockage: Storage, groupe: Groupe): boolean {
  if (estVide(groupe)) {
    effacerGroupe(stockage)
    return true
  }
  try {
    stockage.setItem(CLE_GROUPE, JSON.stringify(groupe))
    return true
  } catch {
    return false
  }
}

export function effacerGroupe(stockage: Storage): void {
  try {
    stockage.removeItem(CLE_GROUPE)
  } catch {
    // Rien à effacer si le stockage est interdit.
  }
}

/** Le groupe sauvé, ou un groupe vide si rien n'est lisible. */
export function chargerGroupe(stockage: Storage): Groupe {
  try {
    const valeur = completer(JSON.parse(stockage.getItem(CLE_GROUPE) ?? 'null'))
    return estGroupe(valeur) ? valeur : GROUPE_VIDE
  } catch {
    return GROUPE_VIDE
  }
}

/** Champs ajoutés après coup : un groupe sauvé par une version précédente reste lisible. */
function completer(valeur: unknown): unknown {
  if (!estObjet(valeur)) return valeur
  const avecPasses = { passes: [], eviterPasses: false, envies: [], ...valeur }
  if (!estObjet(valeur.tirage)) return avecPasses
  return { ...avecPasses, tirage: { vus: [], soiree: false, changes: [], ...valeur.tirage } }
}

export const estObjet = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null
export const estTexte = (v: unknown): v is string => typeof v === 'string'
export const estListe = <T>(v: unknown, estElement: (x: unknown) => x is T): v is T[] =>
  Array.isArray(v) && v.every(estElement)
const avecChamps =
  <T>(...champs: (keyof T & string)[]) =>
  (v: unknown): v is T =>
    estObjet(v) && champs.every((c) => estTexte(v[c]))
export const sansDoublon = (noms: string[]) => new Set(noms.map(cleNom)).size === noms.length

export const estEvenement = avecChamps<Evenement>('date', 'lieu', 'budget', 'notes')
export const estExclusion = avecChamps<Exclusion>('de', 'pour')
const estPaireLien = (v: unknown): v is PaireLien =>
  avecChamps<PaireLien>('de', 'pour', 'lien')(v) && (v.envie === undefined || estTexte(v.envie))
const estEnvie = avecChamps<IdeeCadeau>('pour', 'texte')

export function estTiragePasse(v: unknown): v is TiragePasse {
  return (
    estObjet(v) &&
    estTexte(v.date) &&
    estTexte(v.sel) &&
    estListe(v.empreintes, (e): e is string => estTexte(e) && /^[0-9a-f]{64}$/.test(e))
  )
}

function estServeur(v: unknown): v is { id: string; jeton: string; expire: number } {
  return estObjet(v) && estTexte(v.id) && estTexte(v.jeton) && typeof v.expire === 'number'
}

function estTirage(v: unknown): v is TirageFait {
  return (
    estObjet(v) &&
    (v.serveur === undefined || estServeur(v.serveur)) &&
    (v.repli === undefined || v.repli === 'injoignable' || v.repli === 'refuse') &&
    estListe(v.paires, estPaireLien) &&
    estListe(v.envoyes, estTexte) &&
    estListe(v.vus, estTexte) &&
    (v.changes === undefined || estListe(v.changes, estTexte)) &&
    typeof v.soiree === 'boolean'
  )
}

function estGroupe(v: unknown): v is Groupe {
  return (
    estObjet(v) &&
    estEvenement(v.evenement) &&
    estListe(v.participants, estTexte) &&
    sansDoublon(v.participants) &&
    estListe(v.exclusions, estExclusion) &&
    (v.tirage === null || estTirage(v.tirage)) &&
    estListe(v.passes, estTiragePasse) &&
    typeof v.eviterPasses === 'boolean' &&
    estListe(v.envies, estEnvie)
  )
}
