import { useEffect, useState, type FormEvent } from 'react'
import { chiffrerChamp, genererPaireMessagerie, importerCleGroupe } from '../../crypto/groupe'
import { nettoyerEnvie, nettoyerDebut, LONGUEUR_ENVIE } from '../../domain/envies'
import { nettoyerNom } from '../../domain/noms'
import { useTextes } from '../../i18n/contexte'
import { Bouton, Champ, Planche } from '../commun/ui'
import { images } from '../commun/images'
import { PiedDePage } from '../commun/PiedDePage'
import { useApi } from './contexteApi'
import { texteErreur } from './erreurs'
import { fragmentPerso, type Invitation as LienInvitation } from './liens'
import { lireSauvegarde, memoriser } from './stockage'

/** Le lien d'invitation : un prénom, une idée de cadeau, et son lien personnel en retour. */
export function Invitation({ groupe, kg: kgTexte }: LienInvitation) {
  const textes = useTextes()
  const t = textes.groupe
  const api = useApi()
  const [prenom, setPrenom] = useState('')
  const [idee, setIdee] = useState('')
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  // Déjà inscrit depuis ce navigateur : on retourne sur son papier.
  const dejaInscrit = lireSauvegarde(localStorage)[groupe]
  useEffect(() => {
    if (dejaInscrit?.moi) {
      window.location.hash = fragmentPerso({
        groupe,
        kg: dejaInscrit.kg,
        participant: dejaInscrit.moi.id,
        jeton: dejaInscrit.moi.jeton,
        privee: dejaInscrit.moi.privee,
      })
    }
  }, [groupe, dejaInscrit])

  const inscrire = async (e: FormEvent) => {
    e.preventDefault()
    const nom = nettoyerNom(prenom)
    if (enCours || nom === '') return
    setEnCours(true)
    setErreur(null)
    try {
      const kg = await importerCleGroupe(kgTexte)
      if (!kg) throw new Error('clé')
      const paire = await genererPaireMessagerie()
      const envie = nettoyerEnvie(idee)
      const r = await api.rejoindre(groupe, {
        prenom: await chiffrerChamp(kg, 'prenom', nom),
        ...(envie && { idee: await chiffrerChamp(kg, 'idee', envie) }),
        clePublique: paire.publique,
      })
      memoriser(localStorage, groupe, {
        kg: kgTexte,
        moi: { id: r.participant, jeton: r.jeton, privee: paire.privee },
      })
      window.location.hash = fragmentPerso({
        groupe,
        kg: kgTexte,
        participant: r.participant,
        jeton: r.jeton,
        privee: paire.privee,
      })
    } catch (e) {
      setErreur(texteErreur(textes, e))
      setEnCours(false)
    }
  }

  return (
    <>
      <div className="cadre vue">
        <div className="lien">
          <div className="revelation">
            <h1 className="entree">{t.invitTitre}</h1>
            <p className="chapo entree">{t.invitChapo}</p>
            <form className="bloc" onSubmit={(e) => void inscrire(e)}>
              <Champ etiquette={t.prenomEtiquette}>
                {(props) => (
                  <input
                    {...props}
                    type="text"
                    autoComplete="given-name"
                    maxLength={40}
                    required
                    value={prenom}
                    onChange={(e) => setPrenom(e.target.value)}
                  />
                )}
              </Champ>
              <Champ etiquette={t.ideeEtiquette} aide={t.ideeAide}>
                {(props) => (
                  <input
                    {...props}
                    type="text"
                    maxLength={LONGUEUR_ENVIE}
                    placeholder={t.ideeExemple}
                    value={idee}
                    onChange={(e) => setIdee(nettoyerDebut(e.target.value))}
                  />
                )}
              </Champ>
              {erreur && (
                <p className="message-erreur" role="alert">
                  {erreur}
                </p>
              )}
              <Bouton variante="principal" type="submit" disabled={enCours}>
                {enCours ? t.inscription : t.jeMInscris}
              </Bouton>
            </form>
            <p className="aide">{t.confidentialite}</p>
          </div>
          <Planche className="entree" image={images.carteAnge} alt={textes.accueil.imageAnge} />
        </div>
      </div>
      <PiedDePage mode="inscription" />
    </>
  )
}
