import { useTextesGroupe } from './textesGroupe'
import { cheminLangue } from '../../i18n/langue'
import { Bouton } from '../commun/ui'
import { PiedDePage } from '../commun/PiedDePage'
import { texteErreur } from './erreurs'

/** Chargement d'un groupe, ou l'erreur qui l'empêche, avec le chemin de l'accueil. */
export function EtatChargement({ erreur }: { erreur: unknown }) {
  const textes = useTextesGroupe()
  return (
    <>
      <main className="cadre vue">
        <p role={erreur ? 'alert' : 'status'} className={erreur ? 'message-erreur' : ''}>
          {erreur ? texteErreur(textes, erreur) : textes.groupe.chargement}
        </p>
        <div className="pied-actions">
          <Bouton variante="discret" href={cheminLangue(textes.langue)}>
            {textes.groupe.retourAccueil}
          </Bouton>
        </div>
      </main>
      <PiedDePage mode="inscription" />
    </>
  )
}
