/** Clé de comparaison d'un prénom : « Zoé », « zoé » et « Zoé » (décomposé) sont la même personne. */
export function cleNom(nom: string): string {
  return nom.trim().normalize('NFC').toLocaleLowerCase('fr')
}
