import { useCallback, useEffect, useState } from 'react'
import { importerCleGroupe } from '../../crypto/groupe'
import { useApi } from './contexteApi'
import { dechiffrerEtat, type Vue } from './vue'

const RAFRAICHIR_MS = 20_000

/**
 * L'état du groupe, déchiffré avec Kg, relu toutes les 20 s et au retour sur
 * l'onglet : c'est lui qui dit si le tirage est fait ou si un message attend.
 */
export function useVueGroupe(groupe: string, jeton: string, kgTexte: string) {
  const api = useApi()
  const [vue, setVue] = useState<Vue | null>(null)
  const [erreur, setErreur] = useState<unknown>(null)
  const [cleIllisible, setCleIllisible] = useState(false)

  const recharger = useCallback(async () => {
    try {
      const kg = await importerCleGroupe(kgTexte)
      if (!kg) {
        setCleIllisible(true)
        return
      }
      const lue = await dechiffrerEtat(await api.etat(groupe, jeton), kg)
      setVue(lue)
      setCleIllisible(lue.evenement === null)
      setErreur(null)
    } catch (e) {
      setErreur(e)
    }
  }, [api, groupe, jeton, kgTexte])

  useEffect(() => {
    // Un tour d'horloge : la première lecture ne se fait pas dans le corps de l'effet.
    const depart = setTimeout(() => void recharger(), 0)
    const minuteur = setInterval(() => void recharger(), RAFRAICHIR_MS)
    const retour = () => document.visibilityState === 'visible' && void recharger()
    document.addEventListener('visibilitychange', retour)
    return () => {
      clearTimeout(depart)
      clearInterval(minuteur)
      document.removeEventListener('visibilitychange', retour)
    }
  }, [recharger])

  return { vue, erreur, cleIllisible, recharger }
}
