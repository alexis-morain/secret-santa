import { useCallback, useEffect, useState } from 'react'
import { importerCleGroupe } from '../../crypto/groupe'
import { ErreurApi } from './api'
import { useApi } from './contexteApi'
import { echeanceLocale, lireSauvegarde, memoriser, purger } from './stockage'
import { dechiffrerEtat, type Vue } from './vue'

const RAFRAICHIR_MS = 20_000

/**
 * L'état du groupe, déchiffré avec Kg, relu toutes les 20 s et au retour sur
 * l'onglet : c'est lui qui dit si le tirage est fait ou si un message attend.
 * Si le serveur ne reconnaît plus ce navigateur (retiré, groupe effacé), ce que
 * le navigateur en avait retenu est oublié. `role` dit quel jeton est présenté.
 */
export function useVueGroupe(
  groupe: string,
  jeton: string,
  kgTexte: string,
  role: 'organisateur' | 'participant',
) {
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
      // Date d'effacement connue : le navigateur n'en garde rien au-delà.
      const entree = lireSauvegarde(localStorage)[groupe]
      if (entree && entree.expire === undefined) {
        memoriser(localStorage, groupe, {
          ...entree,
          expire: echeanceLocale(lue.dateEvenement, Date.now()),
        })
      }
    } catch (e) {
      if (e instanceof ErreurApi && (e.code === 'jeton' || e.code === 'introuvable')) {
        purger(localStorage, groupe, e.code, role)
      }
      setErreur(e)
    }
  }, [api, groupe, jeton, kgTexte, role])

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
