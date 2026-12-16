import { ErreurApi } from './api'
import type { Textes } from '../../i18n/textes'

/** Le texte qui explique une erreur de l'API, dans la langue en cours. */
export function texteErreur(t: Textes, erreur: unknown): string {
  const e = t.groupe.erreurs
  if (erreur instanceof ErreurApi) {
    switch (erreur.code) {
      case 'reseau':
        return e.reseau
      case 'complet':
        return e.complet
      case 'deja-tire':
        return e.dejaTire
      case 'introuvable':
        return e.introuvable
      case 'cede-inconnu':
        return e.cedeInconnu
      case 'jeton':
        return e.jeton
      case 'termine':
        return e.termine
      case 'mail-deja-utilise':
        return e.mailDejaUtilise
      case 'sans-rappel':
        return e.sansRappel
      case 'envoi-impossible':
        return e.envoiImpossible
      case 'verification-echouee':
      case 'verification-indisponible':
        return e.verification
      case 'trop-de-confirmations':
        return e.tropDeConfirmations
      case 'trop-de-requetes':
        return e.tropDeRequetes
      case 'requete-invalide':
        return e.requeteInvalide
      case 'tirage-impossible':
        return erreur.raison === 'trop-peu' ? e.tropPeu : e.tirageImpossible
    }
  }
  if (typeof crypto === 'undefined' || !crypto.subtle) return e.navigateur
  return e.interne
}
