/** Une envie tient dans un lien : courte. */
export const LONGUEUR_ENVIE = 300

export function nettoyerEnvie(texte: string): string {
  return texte.trim().slice(0, LONGUEUR_ENVIE)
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
