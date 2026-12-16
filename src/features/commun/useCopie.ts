import { useState } from 'react'

export type EtatCopie = 'rien' | 'copie' | 'echec'

/** Copier un texte dans le presse-papiers ; `etat` dit si c'est fait ou si la copie a échoué. */
export function useCopie(valeur: string): { etat: EtatCopie; copier: () => Promise<void> } {
  const [etat, setEtat] = useState<EtatCopie>('rien')
  const copier = async () => {
    try {
      await navigator.clipboard.writeText(valeur)
      setEtat('copie')
    } catch {
      setEtat('echec')
    }
  }
  return { etat, copier }
}
