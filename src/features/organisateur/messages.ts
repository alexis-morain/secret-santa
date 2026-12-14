import type { Echec } from '../../domain/tirage'
import { fr, type TextesBase } from '../../i18n/textes'

/** Pourquoi le tirage est impossible, en nommant qui bloque. */
export function messageEchec(echec: Echec, { echecs }: TextesBase = fr): string {
  switch (echec.type) {
    case 'trop-peu':
      return echecs.tropPeu
    case 'doublon':
      return echecs.doublon(echec.nom)
    case 'sans-cible':
      return echecs.sansCible(echec.nom)
    case 'blocage':
      return echecs.blocage(echec.donneurs, echec.cibles)
  }
}
