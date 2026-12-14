import { useState } from 'react'
import { useTextesGroupe } from './textesGroupe'
import { cheminLangue } from '../../i18n/langue'
import { Bouton } from '../commun/ui'
import { PiedDePage } from '../commun/PiedDePage'
import { ErreurApi } from './api'
import { useApi } from './contexteApi'
import { texteErreur } from './erreurs'
import type { IdentifiantsRappel } from './liens'

/**
 * La page du lien du mail de confirmation. Elle ne fait rien à l'ouverture (un aperçu de lien
 * ne doit rien confirmer) : un clic, et les rappels sont activés.
 */
export function Confirmation({ groupe, participant, jeton }: IdentifiantsRappel) {
  const textes = useTextesGroupe()
  const t = textes.groupe
  const api = useApi()
  const [etat, setEtat] = useState<'attente' | 'fait' | 'invalide'>('attente')
  const [erreur, setErreur] = useState<string | null>(null)
  const [enCours, setEnCours] = useState(false)

  const confirmer = async () => {
    setEnCours(true)
    setErreur(null)
    try {
      await api.confirmerRappel(groupe, participant, jeton)
      setEtat('fait')
    } catch (e) {
      if (e instanceof ErreurApi && ['jeton', 'introuvable', 'expire'].includes(e.code))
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
          <h1>{t.rappelsConfirmationTitre}</h1>
          {etat === 'attente' && (
            <>
              <p className="chapo">{t.rappelsConfirmationTexte}</p>
              <Bouton variante="principal" onClick={() => void confirmer()} disabled={enCours}>
                {t.rappelsConfirmer}
              </Bouton>
            </>
          )}
          {etat === 'fait' && (
            <p className="chapo" role="status">
              {t.rappelsConfirme}
            </p>
          )}
          {etat === 'invalide' && (
            <p className="message-erreur" role="alert">
              {t.rappelsConfirmationInvalide}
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
