import { apresInteraction } from './apresInteraction'
import type { Verificateur } from './turnstile'

/**
 * Le vrai vérificateur, chargé à la demande : le code de Turnstile (et son script Cloudflare) ne
 * fait pas partie du paquet principal, il n'est téléchargé qu'aux actions qui exigent la vérification.
 */
export const alaDemande: Verificateur = {
  monter(el, rappels) {
    let actif = true
    let nettoyer = () => {}
    // Rien ne part au réseau avant la première interaction : le formulaire s'affiche d'abord.
    void apresInteraction()
      .then(() => (actif ? import('./turnstile') : null))
      .then(
        (m) => {
          if (m && actif) nettoyer = m.verificateurTurnstile.monter(el, rappels)
        },
        () => {
          if (actif) rappels.echec()
        },
      )
    return () => {
      actif = false
      nettoyer()
    }
  },
  jetonDiscret: () =>
    import('./turnstile').then(
      (m) => m.verificateurTurnstile.jetonDiscret(),
      () => null,
    ),
}
