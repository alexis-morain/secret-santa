/** Début et fin du lien : assez pour le reconnaître, pas sept lignes de caractères. */
export function tronquer(lien: string): string {
  return lien.length <= 80 ? lien : `${lien.slice(0, 46)}…${lien.slice(-6)}`
}
