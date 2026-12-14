import { useState, type FormEvent } from 'react'
import { rappelsPossibles } from '../../domain/rappels'
import { useTextesGroupe } from './textesGroupe'
import { Bouton } from '../commun/ui'
import { useApi } from './contexteApi'
import { Verification } from '../commun/Verification'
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
  enAttente,
  dateEvenement,
  prenom,
  onChange,
}: {
  groupe: string
  jeton: string
  actif: boolean
  enAttente: boolean
  dateEvenement: string | null
  /** Le prénom en clair, pour le seul mail de confirmation. */
  prenom: string | null
  onChange: () => void
}) {
  const textes = useTextesGroupe()
  const t = textes.groupe
  const api = useApi()
  const [maintenant] = useState(() => Date.now())
  const [mail, setMail] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const [jetonVerif, setJetonVerif] = useState<string | null>(null)
  const [essaiVerif, setEssaiVerif] = useState(0)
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
    if (mail.trim() === '' || enCours || !jetonVerif) return
    const verif = jetonVerif
    // Un jeton ne sert qu'une fois : un widget neuf pour la prochaine tentative.
    setJetonVerif(null)
    setEssaiVerif((n) => n + 1)
    void agir(() =>
      api.modifierMail(
        groupe,
        jeton,
        { mail: mail.trim(), langue: textes.langue, ...(prenom && { prenomMail: prenom }) },
        verif,
      ),
    )
  }

  return (
    <section className="bloc" aria-labelledby="titre-rappels">
      <h2 id="titre-rappels">{t.rappelsTitre}</h2>
      {enAttente && (
        <>
          <p role="status">{t.rappelsEnAttente}</p>
          <Bouton
            variante="secondaire"
            onClick={() => void agir(() => api.retirerMail(groupe, jeton))}
            disabled={enCours}
          >
            {t.rappelsArreter}
          </Bouton>
        </>
      )}
      {enAttente ? null : rappelsPossibles(dateEvenement, maintenant).aucun && !actif ? (
        <p className="aide">{dateEvenement === null ? t.rappelsSansDate : t.rappelsTropProche}</p>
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
          <Verification onJeton={setJetonVerif} essai={essaiVerif} />
          <Bouton variante="secondaire" type="submit" disabled={enCours || !jetonVerif}>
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
