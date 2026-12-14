import { cleNom } from './noms'
import type { Exclusion } from './tirage'

const meme = (a: string, b: string) => cleNom(a) === cleNom(b)
const existe = (ex: readonly Exclusion[], de: string, pour: string) =>
  ex.some((e) => meme(e.de, de) && meme(e.pour, pour))

/** « de » ne pourra pas tirer « pour » ; avec couple, l'inverse non plus. */
export function ajouterExclusion(
  exclusions: readonly Exclusion[],
  de: string,
  pour: string,
  couple: boolean,
): Exclusion[] {
  if (meme(de, pour)) return [...exclusions]
  const resultat = [...exclusions]
  if (!existe(resultat, de, pour)) resultat.push({ de, pour })
  if (couple && !existe(resultat, pour, de)) resultat.push({ de: pour, pour: de })
  return resultat
}

export function retirerExclusionsDe(exclusions: readonly Exclusion[], nom: string): Exclusion[] {
  return exclusions.filter((e) => !meme(e.de, nom) && !meme(e.pour, nom))
}

export interface LigneExclusion extends Exclusion {
  couple: boolean
}

/** Une ligne par règle affichée : les deux sens d'un couple n'en font qu'une. */
export function regrouperExclusions(exclusions: readonly Exclusion[]): LigneExclusion[] {
  const lignes: LigneExclusion[] = []
  for (const e of exclusions) {
    if (lignes.some((l) => l.couple && meme(l.de, e.pour) && meme(l.pour, e.de))) continue
    lignes.push({ ...e, couple: existe(exclusions, e.pour, e.de) })
  }
  return lignes
}

/** Retire la règle affichée (les deux sens si c'est un couple). */
export function retirerLigne(exclusions: readonly Exclusion[], ligne: LigneExclusion): Exclusion[] {
  return exclusions.filter(
    (e) =>
      !(meme(e.de, ligne.de) && meme(e.pour, ligne.pour)) &&
      !(ligne.couple && meme(e.de, ligne.pour) && meme(e.pour, ligne.de)),
  )
}
