/** Une envie tient dans un lien : courte. */
export const LONGUEUR_ENVIE = 300

/** Coupée en caractères entiers (un emoji n'est jamais tranché en deux). */
export function nettoyerEnvie(texte: string): string {
  return Array.from(texte.trim()).slice(0, LONGUEUR_ENVIE).join('')
}

/** Pendant la saisie : pas d'espaces en tête, la fin reste libre (on tape encore). */
export function nettoyerDebut(texte: string): string {
  return texte.replace(/^\s+/, '')
}

/**
 * L'adresse si l'envie est un lien web (http ou https) et rien d'autre ;
 * sinon null. Jamais de javascript:, data: ou autre schéma cliquable.
 */
export function adresseSure(texte: string): string | null {
  const candidat = texte.trim()
  if (/\s/.test(candidat)) return null
  try {
    const url = new URL(candidat)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null
  } catch {
    return null
  }
}
