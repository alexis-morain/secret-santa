import { createContext, useContext } from 'react'
import type { Verificateur } from './turnstile'

/**
 * Le vérificateur anti-robot que les tests (ou un autre fournisseur) imposent. Sans fournisseur,
 * c'est `alaDemande` (chargé avec les écrans qui en ont besoin, pas avec le paquet principal).
 */
export const ContexteVerificateur = createContext<Verificateur | null>(null)

export const useVerificateurImpose = (): Verificateur | null => useContext(ContexteVerificateur)
