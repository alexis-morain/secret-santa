import { useState } from 'react'
import type { Evenement } from '../../domain/evenement'
import { formaterDateFr } from '../../i18n/dates'
import type { TirageFait } from '../organisateur/groupe'

interface Props {
  tirage: TirageFait
  evenement: Evenement
  onChange: (tirage: TirageFait) => void
  onQuitter: () => void
}

/** Un téléphone qui passe de main en main : chacun ne voit que sa cible. */
type Etape = { ecran: 'liste' } | { ecran: 'qui'; nom: string } | { ecran: 'cible'; nom: string }

export function ModeSoiree({ tirage, evenement, onChange, onQuitter }: Props) {
  const [etape, setEtape] = useState<Etape>({ ecran: 'liste' })
  const total = tirage.paires.length
  const vus = tirage.vus.length

  if (etape.ecran === 'qui') {
    const dejaVu = tirage.vus.includes(etape.nom)
    return (
      <div className="soiree">
        <p className="soiree-question">Tu es bien {etape.nom} ?</p>
        {dejaVu && (
          <p className="aide">
            {etape.nom} a déjà vu sa cible. Tu peux la revoir si tu l’as oubliée.
          </p>
        )}
        <button className="btn-lancer" onClick={() => setEtape({ ecran: 'cible', nom: etape.nom })}>
          Oui, c’est moi
        </button>
        <button className="btn-reset" onClick={() => setEtape({ ecran: 'liste' })}>
          Non, retour
        </button>
      </div>
    )
  }

  if (etape.ecran === 'cible') {
    const paire = tirage.paires.find((p) => p.de === etape.nom)
    const cacher = () => {
      if (!tirage.vus.includes(etape.nom)) onChange({ ...tirage, vus: [...tirage.vus, etape.nom] })
      setEtape({ ecran: 'liste' })
    }
    return (
      <div className="soiree">
        <p className="reveal-subtitle">{etape.nom}, tu offres à…</p>
        <div className="nom-cible" data-testid="cible">
          {paire?.pour}
        </div>
        <div className="infos-event">
          <p>
            <strong>Date :</strong> {formaterDateFr(evenement.date)}
          </p>
          <p>
            <strong>Lieu :</strong> {evenement.lieu || 'Surprise'}
          </p>
          <p>
            <strong>Budget :</strong> {evenement.budget || 'Libre'}
          </p>
        </div>
        <button className="btn-lancer" onClick={cacher}>
          J’ai vu, je cache
        </button>
      </div>
    )
  }

  return (
    <div className="soiree">
      <h2>
        <span className="emoji">🎉</span> Mode soirée
      </h2>
      {vus < total ? (
        <p className="aide">
          Passe le téléphone. Chacun touche son prénom, regarde sa cible sans la montrer, puis la
          cache avant de passer au suivant.
        </p>
      ) : (
        <p className="soiree-fin" role="status">
          Tout le monde a vu sa cible. Bonne soirée !
        </p>
      )}
      <p className="compteur-envois" aria-live="polite">
        {vus} sur {total} ont vu leur cible
      </p>
      <div className="soiree-noms">
        {tirage.paires.map(({ de }) => {
          const dejaVu = tirage.vus.includes(de)
          return (
            <button
              key={de}
              className={dejaVu ? 'soiree-nom deja-vu' : 'soiree-nom'}
              aria-label={dejaVu ? `${de}, déjà vu` : de}
              onClick={() => setEtape({ ecran: 'qui', nom: de })}
            >
              {de}
              {dejaVu && <span aria-hidden="true"> ✓</span>}
            </button>
          )
        })}
      </div>
      <button className="btn-reset" onClick={onQuitter}>
        Quitter le mode soirée
      </button>
    </div>
  )
}
