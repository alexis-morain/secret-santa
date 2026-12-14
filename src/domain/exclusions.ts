import { cleNom } from './noms'
import type { Exclusion } from './tirage'

const memeNom = (a: string, b: string) => cleNom(a) === cleNom(b)
const estLaMeme = (e: Exclusion, de: string, pour: string) =>
  memeNom(e.de, de) && memeNom(e.pour, pour)
const existeExclusion = (ex: readonly Exclusion[], de: string, pour: string) =>
  ex.some((e) => estLaMeme(e, de, pour))

/** « de » ne pourra pas tirer « pour » ; avec couple, l'inverse non plus. */
export function ajouterExclusion(
  exclusions: readonly Exclusion[],
  de: string,
  pour: string,
  couple: boolean,
): Exclusion[] {
  if (memeNom(de, pour)) return [...exclusions]
  const resultat = [...exclusions]
  if (!existeExclusion(resultat, de, pour)) resultat.push({ de, pour })
  if (couple && !existeExclusion(resultat, pour, de)) resultat.push({ de: pour, pour: de })
  return resultat
}

export function retirerExclusionsDe(exclusions: readonly Exclusion[], nom: string): Exclusion[] {
  return exclusions.filter((e) => !memeNom(e.de, nom) && !memeNom(e.pour, nom))
}

export interface LigneExclusion extends Exclusion {
  couple: boolean
}

/** Une ligne par règle affichée : les deux sens d'un couple n'en font qu'une. */
export function regrouperExclusions(exclusions: readonly Exclusion[]): LigneExclusion[] {
  const lignes: LigneExclusion[] = []
  for (const e of exclusions) {
    if (lignes.some((l) => l.couple && estLaMeme(l, e.pour, e.de))) continue
    lignes.push({ ...e, couple: existeExclusion(exclusions, e.pour, e.de) })
  }
  return lignes
}

/** Retire la règle affichée (les deux sens si c'est un couple). */
export function retirerLigne(exclusions: readonly Exclusion[], ligne: LigneExclusion): Exclusion[] {
  return exclusions.filter(
    (e) =>
      !estLaMeme(e, ligne.de, ligne.pour) && !(ligne.couple && estLaMeme(e, ligne.pour, ligne.de)),
  )
}
