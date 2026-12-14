import type { Echec } from '../../domain/tirage'

function enumerer(noms: readonly string[]): string {
  if (noms.length <= 1) return noms.join('')
  return `${noms.slice(0, -1).join(', ')} et ${noms.at(-1) ?? ''}`
}

/** Pourquoi le tirage est impossible, en nommant qui bloque. */
export function messageEchec(echec: Echec): string {
  switch (echec.type) {
    case 'trop-peu':
      return 'Il faut au moins 2 personnes.'
    case 'doublon':
      return `« ${echec.nom} » est déjà dans la liste.`
    case 'sans-cible':
      return `${echec.nom} ne peut offrir à personne : retire une de ses exclusions.`
    case 'blocage':
      return `${enumerer(echec.donneurs)} ne peuvent offrir qu’à ${enumerer(echec.cibles)} : il manque une personne. Retire une exclusion.`
  }
}
