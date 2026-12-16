import { useId, useState } from 'react'
import { LONGUEUR_ENVIE, nettoyerDebut } from '../../domain/envies'
import { nettoyerNom } from '../../domain/noms'
import { Bouton, Champ } from '../commun/ui'
import { useTextes } from '../../i18n/contexte'
import type { TirageFait } from './groupe'
import type { ResultatAjout } from './retardataire'

export type Ajouter = (demande: {
  nom: string
  idee: string
  cede: string
}) => Promise<ResultatAjout>

/**
 * Quelqu'un arrive après le tirage. L'organisateur choisit qui lui offre ; la liste ne montre
 * que des donneurs, jamais ce qu'ils tirent, et aucun message d'erreur ne cite une cible.
 */
export function Retardataire({ tirage, onAjouter }: { tirage: TirageFait; onAjouter: Ajouter }) {
  const { resultats: t } = useTextes()
  const idTitre = useId()
  const [nom, setNom] = useState('')
  const [idee, setIdee] = useState('')
  const [cede, setCede] = useState('')
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [fait, setFait] = useState<{ nom: string; cede: string } | null>(null)

  // Une seule table raison → texte ; seul le doublon nomme quelqu'un (un prénom déjà au groupe).
  const messages = {
    vide: t.tardifVide,
    inconnu: t.tardifSansDonneur,
    chiffrement: t.tardifChiffrement,
    injoignable: t.tardifInjoignable,
    refuse: t.tardifRefuse,
    complet: t.tardifComplet,
    efface: t.tardifEfface,
  }

  const ajouter = async () => {
    setFait(null)
    if (nettoyerNom(nom) === '') return setErreur(t.tardifVide)
    if (cede === '') return setErreur(t.tardifSansDonneur)
    setErreur(null)
    setEnCours(true)
    try {
      const r = await onAjouter({ nom, idee, cede })
      if (r.ok) {
        setFait({ nom: nettoyerNom(nom), cede })
        setNom('')
        setIdee('')
        setCede('')
      } else {
        setErreur(r.raison === 'doublon' ? t.tardifDoublon(r.existant) : messages[r.raison])
      }
    } finally {
      setEnCours(false)
    }
  }

  return (
    <section className="bloc-soiree bloc-tardif" aria-labelledby={idTitre}>
      <h2 id={idTitre}>{t.tardifTitre}</h2>
      <p className="aide">{t.tardifAide}</p>
      <Champ etiquette={t.tardifNom}>
        {(props) => (
          <input
            {...props}
            type="text"
            value={nom}
            maxLength={40}
            onChange={(e) => setNom(e.target.value)}
          />
        )}
      </Champ>
      <Champ etiquette={t.tardifIdee}>
        {(props) => (
          <input
            {...props}
            type="text"
            value={idee}
            maxLength={LONGUEUR_ENVIE}
            onChange={(e) => setIdee(nettoyerDebut(e.target.value))}
          />
        )}
      </Champ>
      <Champ etiquette={t.tardifCede} aide={t.tardifCedeAide}>
        {(props) => (
          <select {...props} value={cede} onChange={(e) => setCede(e.target.value)}>
            <option value="">{t.tardifCedeChoix}</option>
            {tirage.paires.map((p) => (
              <option key={p.de} value={p.de}>
                {p.de}
              </option>
            ))}
          </select>
        )}
      </Champ>
      {erreur && (
        <p className="message-erreur" role="alert">
          {erreur}
        </p>
      )}
      {fait && (
        <p className="aide" role="status">
          {t.tardifFait(fait.nom, fait.cede)}
        </p>
      )}
      <Bouton variante="secondaire" disabled={enCours} onClick={() => void ajouter()}>
        {enCours ? t.tardifEnCours : t.tardifBouton}
      </Bouton>
    </section>
  )
}
