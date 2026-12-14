/**
 * Lien court : `2.<id du tirage, 8><rang, 1 à 2 caractères en base 36>.<clé, 22>`.
 * Le texte chiffré de la mission est gardé par le serveur sous (id, rang) ; la clé ne
 * quitte jamais le fragment. 8 + 2 + 22 caractères : une adresse d'environ 75 caractères.
 */

export interface LienCourt {
  id: string
  rang: number
  cle: string
}

const FORME = /^2\.([A-Za-z0-9_-]{8})([0-9a-z]{1,2})\.([A-Za-z0-9_-]{22})$/

/** Rang de 0 à 1295 : deux caractères en base 36 au plus. */
export function rangEnTexte(rang: number): string {
  if (!Number.isInteger(rang) || rang < 0 || rang > 1295)
    throw new RangeError(`Rang invalide : ${rang}`)
  return rang.toString(36)
}

export function fragmentCourt({ id, rang, cle }: LienCourt): string {
  return `2.${id}${rangEnTexte(rang)}.${cle}`
}

/** null pour tout fragment qui n'est pas exactement un lien court. */
export function lireFragmentCourt(fragment: string): LienCourt | null {
  const m = FORME.exec(fragment)
  if (!m) return null
  return { id: m[1] as string, rang: parseInt(m[2] as string, 36), cle: m[3] as string }
}
