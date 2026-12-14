import { useState } from 'react'
import { courrielDe } from './textesCourriel'
import { useTextes } from '../../i18n/contexte'
import { cheminLangue } from '../../i18n/langue'
import { Bouton } from '../commun/ui'
import { PiedDePage } from '../commun/PiedDePage'
import { ErreurApi } from './api'
import { useApi } from './contexteApi'
import { texteErreur } from './erreurs'
import type { IdentifiantsRappel } from './liens'

/**
 * La page du lien « me désinscrire » des mails de rappel. Elle ne fait rien à l'ouverture
 * (un aperçu de lien ne doit désinscrire personne) : un clic, et c'est fait.
 */
export function Desinscription({ groupe, participant, jeton }: IdentifiantsRappel) {
  const textes = useTextes()
  const t = textes.groupe
  const c = courrielDe(textes.langue)
  const api = useApi()
  const [etat, setEtat] = useState<'attente' | 'fait' | 'invalide'>('attente')
  const [erreur, setErreur] = useState<string | null>(null)
  const [enCours, setEnCours] = useState(false)

  const desinscrire = async () => {
    setEnCours(true)
    setErreur(null)
    try {
      await api.desabonnerRappel(groupe, participant, jeton)
      setEtat('fait')
    } catch (e) {
      if (e instanceof ErreurApi && (e.code === 'jeton' || e.code === 'introuvable'))
        setEtat('invalide')
      else setErreur(texteErreur(textes, e))
    } finally {
      setEnCours(false)
    }
  }

  return (
    <>
      <main className="cadre vue">
        <div className="revelation">
          <h1>{t.rappelsTitre}</h1>
          {etat === 'attente' && (
            <>
              <p className="chapo">{c.rappelsDesinscription}</p>
              <Bouton variante="principal" onClick={() => void desinscrire()} disabled={enCours}>
                {t.rappelsArreter}
              </Bouton>
            </>
          )}
          {etat === 'fait' && (
            <p className="chapo" role="status">
              {c.rappelsDesinscrit}
            </p>
          )}
          {etat === 'invalide' && (
            <p className="message-erreur" role="alert">
              {c.rappelsLienInvalide}
            </p>
          )}
          {erreur && (
            <p className="message-erreur" role="alert">
              {erreur}
            </p>
          )}
          <Bouton variante="discret" href={cheminLangue(textes.langue)}>
            {t.retourAccueil}
          </Bouton>
        </div>
      </main>
      <PiedDePage mode="inscription" />
    </>
  )
}
