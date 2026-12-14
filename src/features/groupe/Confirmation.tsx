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
 * La page du lien du mail de confirmation. Elle ne fait rien à l'ouverture (un aperçu de lien
 * ne doit rien confirmer) : un clic, et les rappels sont activés.
 */
export function Confirmation({ groupe, participant, jeton }: IdentifiantsRappel) {
  const textes = useTextes()
  const t = textes.groupe
  const c = courrielDe(textes.langue)
  const api = useApi()
  const [etat, setEtat] = useState<'attente' | 'fait' | 'deja' | 'invalide'>('attente')
  const [erreur, setErreur] = useState<string | null>(null)
  const [enCours, setEnCours] = useState(false)

  const confirmer = async () => {
    setEnCours(true)
    setErreur(null)
    try {
      await api.confirmerRappel(groupe, participant, jeton)
      setEtat('fait')
    } catch (e) {
      if (e instanceof ErreurApi && e.code === 'deja-confirme') setEtat('deja')
      else if (e instanceof ErreurApi && ['jeton', 'introuvable', 'expire'].includes(e.code))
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
          <h1>{c.rappelsConfirmationTitre}</h1>
          {etat === 'attente' && (
            <>
              <p className="chapo">{c.rappelsConfirmationTexte}</p>
              <Bouton variante="principal" onClick={() => void confirmer()} disabled={enCours}>
                {c.rappelsConfirmer}
              </Bouton>
            </>
          )}
          {etat === 'fait' && (
            <p className="chapo" role="status">
              {c.rappelsConfirme}
            </p>
          )}
          {etat === 'deja' && (
            <p className="chapo" role="status">
              {c.rappelsDejaConfirme}
            </p>
          )}
          {etat === 'invalide' && (
            <p className="message-erreur" role="alert">
              {c.rappelsConfirmationInvalide}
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
