import { createContext, useContext } from 'react'
import type { Verificateur } from './turnstile'

/**
 * Le vrai vérificateur, chargé à la demande : le code de Turnstile (et son script Cloudflare) ne
 * fait pas partie du paquet principal, il n'est téléchargé qu'aux actions qui exigent la vérification.
 */
const verificateurALaDemande: Verificateur = {
  monter(el, rappels) {
    let actif = true
    let nettoyer = () => {}
    void import('./turnstile').then(
      (m) => {
        if (actif) nettoyer = m.verificateurTurnstile.monter(el, rappels)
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

/** Le vérificateur anti-robot ; les tests y mettent un faux. */
export const ContexteVerificateur = createContext<Verificateur>(verificateurALaDemande)

export const useVerificateur = (): Verificateur => useContext(ContexteVerificateur)
