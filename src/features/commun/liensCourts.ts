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

const JOUR = 86_400_000

/**
 * La date d'événement à envoyer au serveur pour fixer l'effacement, ou rien si le serveur la
 * refuserait (même fenêtre que worker/validation.ts : finie depuis plus d'un jour, ou à plus de
 * 790 jours). Sans date, le serveur efface 90 jours après la création.
 */
export function dateAcceptee(date: string, maintenant: number): string | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return undefined
  const debut = Date.parse(`${date}T00:00:00Z`)
  if (Number.isNaN(debut) || new Date(debut).toISOString().slice(0, 10) !== date) return undefined
  if (debut + JOUR <= maintenant - JOUR) return undefined
  if (debut > maintenant + 790 * JOUR) return undefined
  return date
}

/** Quand le serveur effacera le tirage : 30 jours après la fin de l'événement, sinon 90 jours après la création. */
export function echeanceServeur(date: string | undefined, maintenant: number): number {
  return date === undefined ? maintenant + 90 * JOUR : Date.parse(`${date}T00:00:00Z`) + 31 * JOUR
}
