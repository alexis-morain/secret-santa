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
  /** Les donneurs n'ont à eux tous que ces cibles, exactement une de moins qu'eux. */
  | { type: 'blocage'; donneurs: string[]; cibles: string[] }

export type Resultat = { ok: true; paires: Paire[] } | { ok: false; echec: Echec }

export interface Options {
  /** Nombre de permutations essayées avant le repli par appariement. */
  essaisMax?: number
}

/**
 * Le repli n'arrive que si moins d'une permutation sur ~20 000 est valide
 * (probabilité d'échec du rejet : e^-10). Pour un groupe réel (dizaines de
 * personnes, quelques couples), plus d'une permutation sur dix l'est.
 */
const ESSAIS_MAX = 200_000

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
  const echecNoms = verifierNoms(participants)
  if (echecNoms) return { ok: false, echec: echecNoms }
  const permis = matricePermis(participants, exclusions)
  const echec = diagnostiquer(participants, permis)
  if (echec) return { ok: false, echec }

  const n = participants.length
  const essaisMax = options.essaisMax ?? ESSAIS_MAX
  for (let essai = 0; essai < essaisMax; essai++) {
    const cibles = fisherYates(n, hasard)
    if (cibles.every((c, i) => requis(permis[i])[c])) {
      return { ok: true, paires: versPaires(participants, cibles) }
    }
  }

  const melanger = (liste: number[]) =>
    fisherYates(liste.length, hasard).map((i) => requis(liste[i]))
  const voisins = permis.map((ligne) => melanger(indicesPermis(ligne)))
  const { cibleDe } = apparier(voisins, melanger(participants.map((_, i) => i)))
  return { ok: true, paires: versPaires(participants, cibleDe) }
}

/** null si un tirage est possible, sinon la raison, en nommant les personnes en cause. */
export function verifierFaisable(
  participants: readonly string[],
  exclusions: readonly Exclusion[],
): Echec | null {
  return (
    verifierNoms(participants) ??
    diagnostiquer(participants, matricePermis(participants, exclusions))
  )
}

function verifierNoms(participants: readonly string[]): Echec | null {
  if (participants.length < 2) return { type: 'trop-peu' }
  const vus = new Set<string>()
  for (const nom of participants) {
    const cle = cleNom(nom)
    if (vus.has(cle)) return { type: 'doublon', nom }
    vus.add(cle)
  }
  return null
}

function diagnostiquer(participants: readonly string[], permis: boolean[][]): Echec | null {
  const voisins = permis.map(indicesPermis)
  const sansCible = voisins.findIndex((v) => v.length === 0)
  if (sansCible !== -1) return { type: 'sans-cible', nom: requis(participants[sansCible]) }

  const { bloques } = apparier(
    voisins,
    participants.map((_, i) => i),
  )
  if (!bloques) return null
  const noms = (indices: Set<number>) =>
    [...indices].sort((a, b) => a - b).map((i) => requis(participants[i]))
  return { type: 'blocage', donneurs: noms(bloques.donneurs), cibles: noms(bloques.cibles) }
}

/** permis[i][j] : la personne i peut offrir à la personne j. */
function matricePermis(
  participants: readonly string[],
  exclusions: readonly Exclusion[],
): boolean[][] {
  const index = new Map(participants.map((nom, i) => [cleNom(nom), i]))
  const permis = participants.map((_, i) => participants.map((_autre, j) => i !== j))
  for (const { de, pour } of exclusions) {
    const i = index.get(cleNom(de))
    const j = index.get(cleNom(pour))
    if (i === undefined || j === undefined) continue
    requis(permis[i])[j] = false
  }
  return permis
}

function indicesPermis(ligne: boolean[]): number[] {
  return ligne.flatMap((ok, j) => (ok ? [j] : []))
}

function fisherYates(n: number, hasard: Hasard): number[] {
  const t = Array.from({ length: n }, (_, i) => i)
  for (let i = n - 1; i > 0; i--) {
    const j = hasard(i + 1)
    const tmp = requis(t[i])
    t[i] = requis(t[j])
    t[j] = tmp
  }
  return t
}

function versPaires(participants: readonly string[], cibles: readonly number[]): Paire[] {
  return participants.map((de, i) => ({ de, pour: requis(participants[requis(cibles[i])]) }))
}

/** Les index du moteur sont toujours valides : une absence est un bug, pas un cas à masquer. */
function requis<T>(valeur: T | undefined): T {
  if (valeur === undefined) throw new Error('Moteur de tirage : index hors limites')
  return valeur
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
    const augmenter = (donneur: number): boolean => {
      donneursVus.add(donneur)
      for (const cible of requis(voisins[donneur])) {
        if (ciblesVues.has(cible)) continue
        ciblesVues.add(cible)
        const occupant = requis(donneurDe[cible])
        if (occupant === -1 || augmenter(occupant)) {
          donneurDe[cible] = donneur
          cibleDe[donneur] = cible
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
