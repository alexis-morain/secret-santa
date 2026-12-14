import { cleNom } from './noms'

export interface Paire {
  de: string
  pour: string
}

/** « de » ne peut pas tirer « pour ». Un couple = deux exclusions, une dans chaque sens. */
export interface Exclusion {
  de: string
  pour: string
}

/** Entier uniforme dans [0, borne). Injecté pour garder le moteur pur et testable. */
export type Hasard = (borne: number) => number

export type Echec =
  | { type: 'trop-peu' }
  | { type: 'doublon'; nom: string }
  | { type: 'sans-cible'; nom: string }
  | { type: 'blocage'; donneurs: string[]; cibles: string[] }

export type Resultat = { ok: true; paires: Paire[] } | { ok: false; echec: Echec }

export interface Options {
  /** Nombre de permutations essayées avant le repli par appariement. */
  essaisMax?: number
}

const ESSAIS_MAX = 20_000

/**
 * Tire une attribution : chacun offre à une personne et reçoit d'une personne,
 * jamais soi-même, jamais une paire exclue.
 *
 * Méthode : permutation de Fisher-Yates, rejetée tant qu'elle viole une règle.
 * Chaque attribution valide sort donc avec la même probabilité. Si les règles
 * sont si serrées que le rejet n'aboutit pas, repli sur un appariement aléatoire
 * (toujours valide, distribution non garantie uniforme).
 */
export function tirer(
  participants: readonly string[],
  exclusions: readonly Exclusion[],
  hasard: Hasard,
  options: Options = {},
): Resultat {
  const echec = verifierFaisable(participants, exclusions)
  if (echec) return { ok: false, echec }

  const permis = matricePermis(participants, exclusions)
  const n = participants.length
  const essaisMax = options.essaisMax ?? ESSAIS_MAX

  for (let essai = 0; essai < essaisMax; essai++) {
    const cibles = fisherYates(n, hasard)
    if (cibles.every((c, i) => permis[i]?.[c]))
      return { ok: true, paires: versPaires(participants, cibles) }
  }

  const ordre = (liste: number[]) => fisherYates(liste.length, hasard).map((i) => liste[i] ?? -1)
  const voisins = permis.map((ligne) => ordre(indicesVrais(ligne)))
  const { cibleDe } = apparier(voisins, ordre(participants.map((_, i) => i)))
  return { ok: true, paires: versPaires(participants, cibleDe) }
}

/** null si un tirage est possible, sinon la raison, en nommant les personnes en cause. */
export function verifierFaisable(
  participants: readonly string[],
  exclusions: readonly Exclusion[],
): Echec | null {
  if (participants.length < 2) return { type: 'trop-peu' }

  const vus = new Set<string>()
  for (const nom of participants) {
    const cle = cleNom(nom)
    if (vus.has(cle)) return { type: 'doublon', nom }
    vus.add(cle)
  }

  const permis = matricePermis(participants, exclusions)
  const voisins = permis.map(indicesVrais)
  const seul = voisins.findIndex((v) => v.length === 0)
  if (seul !== -1) return { type: 'sans-cible', nom: participants[seul] ?? '' }

  const { bloques } = apparier(
    voisins,
    participants.map((_, i) => i),
  )
  if (!bloques) return null
  const nom = (i: number) => participants[i] ?? ''
  return {
    type: 'blocage',
    donneurs: [...bloques.donneurs].sort((a, b) => a - b).map(nom),
    cibles: [...bloques.cibles].sort((a, b) => a - b).map(nom),
  }
}

function matricePermis(
  participants: readonly string[],
  exclusions: readonly Exclusion[],
): boolean[][] {
  const index = new Map(participants.map((nom, i) => [cleNom(nom), i]))
  const permis = participants.map((_, i) => participants.map((__, j) => i !== j))
  for (const { de, pour } of exclusions) {
    const i = index.get(cleNom(de))
    const j = index.get(cleNom(pour))
    if (i === undefined || j === undefined) continue
    const ligne = permis[i]
    if (ligne) ligne[j] = false
  }
  return permis
}

function indicesVrais(ligne: boolean[]): number[] {
  return ligne.flatMap((ok, j) => (ok ? [j] : []))
}

function fisherYates(n: number, hasard: Hasard): number[] {
  const t = Array.from({ length: n }, (_, i) => i)
  for (let i = n - 1; i > 0; i--) {
    const j = hasard(i + 1)
    const a = t[i] ?? i
    t[i] = t[j] ?? j
    t[j] = a
  }
  return t
}

function versPaires(participants: readonly string[], cibles: readonly number[]): Paire[] {
  return participants.map((de, i) => ({ de, pour: participants[cibles[i] ?? -1] ?? '' }))
}

/**
 * Appariement biparti (chemins augmentants de Kuhn). Si quelqu'un reste sans
 * cible, les donneurs visités lors de l'échec n'ont à eux tous que les cibles
 * visitées, une de moins qu'eux : c'est le blocage (théorème de Hall).
 */
function apparier(
  voisins: readonly number[][],
  ordreDonneurs: readonly number[],
): { cibleDe: number[]; bloques: { donneurs: Set<number>; cibles: Set<number> } | null } {
  const n = voisins.length
  const donneurDe = new Array<number>(n).fill(-1)
  const cibleDe = new Array<number>(n).fill(-1)

  for (const depart of ordreDonneurs) {
    const donneursVus = new Set<number>()
    const ciblesVues = new Set<number>()
    const augmenter = (d: number): boolean => {
      donneursVus.add(d)
      for (const c of voisins[d] ?? []) {
        if (ciblesVues.has(c)) continue
        ciblesVues.add(c)
        const occupant = donneurDe[c] ?? -1
        if (occupant === -1 || augmenter(occupant)) {
          donneurDe[c] = d
          cibleDe[d] = c
          return true
        }
      }
      return false
    }
    if (!augmenter(depart)) {
      return { cibleDe, bloques: { donneurs: donneursVus, cibles: ciblesVues } }
    }
  }
  return { cibleDe, bloques: null }
}
