import { useState, type FormEvent } from 'react'
import { useTextes } from '../../i18n/contexte'
import { Bouton } from '../commun/ui'
import { useApi } from './contexteApi'
import { ChampMail } from './ChampMail'
import { texteErreur } from './erreurs'

/**
 * Les rappels par mail de la page personnelle : ajouter une adresse, ou arrêter d'un clic.
 * L'adresse n'est jamais relue du serveur : on sait seulement qu'il en garde une.
 */
export function RappelsMail({
  groupe,
  jeton,
  actif,
  aUneDate,
  onChange,
}: {
  groupe: string
  jeton: string
  actif: boolean
  aUneDate: boolean
  onChange: () => void
}) {
  const textes = useTextes()
  const t = textes.groupe
  const api = useApi()
  const [mail, setMail] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const [enCours, setEnCours] = useState(false)

  const agir = async (action: () => Promise<unknown>) => {
    setEnCours(true)
    setErreur(null)
    try {
      await action()
      setMail('')
      onChange()
    } catch (e) {
      setErreur(texteErreur(textes, e))
    } finally {
      setEnCours(false)
    }
  }
  const activer = (e: FormEvent) => {
    e.preventDefault()
    if (mail.trim() === '' || enCours) return
    void agir(() => api.modifierMail(groupe, jeton, mail.trim(), textes.langue))
  }

  return (
    <section className="bloc" aria-labelledby="titre-rappels">
      <h2 id="titre-rappels">{t.rappelsTitre}</h2>
      {!aUneDate ? (
        <p className="aide">{t.rappelsSansDate}</p>
      ) : actif ? (
        <>
          <p role="status">{t.rappelsActifs}</p>
          <Bouton
            variante="secondaire"
            onClick={() => void agir(() => api.retirerMail(groupe, jeton))}
            disabled={enCours}
          >
            {t.rappelsArreter}
          </Bouton>
        </>
      ) : (
        <form onSubmit={activer}>
          <ChampMail valeur={mail} onChange={setMail} />
          <Bouton variante="secondaire" type="submit" disabled={enCours}>
            {t.rappelsActiver}
          </Bouton>
        </form>
      )}
      {erreur && (
        <p className="message-erreur" role="alert">
          {erreur}
        </p>
      )}
    </section>
  )
}
