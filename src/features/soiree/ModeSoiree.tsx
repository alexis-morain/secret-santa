import { useEffect, useRef, useState } from 'react'
import type { Evenement } from '../../domain/evenement'
import { InfosEvenement } from '../commun/InfosEvenement'
import { marquerVu, type TirageFait } from '../organisateur/groupe'

interface Props {
  tirage: TirageFait
  evenement: Evenement
  onChange: (tirage: TirageFait) => void
  onQuitter: () => void
}

/** Un téléphone qui passe de main en main : chacun ne voit que sa cible. */
type Etape =
  { ecran: 'liste' } | { ecran: 'confirmation'; nom: string } | { ecran: 'revelation'; nom: string }

/** Garde l'écran allumé : un téléphone verrouillé ne passe plus de main en main. */
function useEcranAllume() {
  useEffect(() => {
    let verrou: WakeLockSentinel | null = null
    let actif = true
    navigator.wakeLock
      ?.request('screen')
      .then((v) => {
        if (actif) verrou = v
        else void v.release()
      })
      .catch(() => {
        // Refusé (batterie faible, navigateur) : la soirée continue sans.
      })
    return () => {
      actif = false
      void verrou?.release()
    }
  }, [])
}

export function ModeSoiree({ tirage, evenement, onChange, onQuitter }: Props) {
  const [etape, setEtape] = useState<Etape>({ ecran: 'liste' })
  const titre = useRef<HTMLHeadingElement>(null)
  useEcranAllume()

  // Chaque écran remplace le précédent : le focus suit, pour le clavier et les lecteurs d'écran.
  useEffect(() => {
    titre.current?.focus()
  }, [etape])

  const total = tirage.paires.length
  const vus = tirage.vus.length

  if (etape.ecran === 'confirmation') {
    const dejaVu = tirage.vus.includes(etape.nom)
    return (
      <div className="soiree">
        <h1 ref={titre} tabIndex={-1} className="soiree-titre">
          Tu es bien {etape.nom} ?
        </h1>
        {dejaVu && (
          <p className="aide">
            {etape.nom} a déjà vu sa cible. Tu peux la revoir si tu l’as oubliée.
          </p>
        )}
        <button
          className="bouton-principal"
          onClick={() => setEtape({ ecran: 'revelation', nom: etape.nom })}
        >
          Oui, c’est moi
        </button>
        <button className="bouton-discret" onClick={() => setEtape({ ecran: 'liste' })}>
          Non, retour
        </button>
      </div>
    )
  }

  if (etape.ecran === 'revelation') {
    const paire = tirage.paires.find((p) => p.de === etape.nom)
    const vuEtCache = () => {
      onChange(marquerVu(tirage, etape.nom))
      setEtape({ ecran: 'liste' })
    }
    return (
      <div className="soiree">
        <h1 ref={titre} tabIndex={-1} className="soiree-titre">
          {etape.nom}, tu offres à…
        </h1>
        <div className="papier papier-revele">
          <div className="nom-cible" data-testid="cible">
            {paire?.pour}
          </div>
        </div>
        <InfosEvenement evenement={evenement} />
        <button className="bouton-principal" onClick={vuEtCache}>
          J’ai vu, je cache
        </button>
      </div>
    )
  }

  return (
    <div className="soiree">
      <h1 ref={titre} tabIndex={-1} className="soiree-titre">
        Mode soirée
      </h1>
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
      <p className="compteur" aria-live="polite">
        {vus} sur {total} ont vu leur cible
      </p>
      <div className="soiree-noms">
        {tirage.paires.map(({ de }) => {
          const dejaVu = tirage.vus.includes(de)
          return (
            <button
              key={de}
              className={dejaVu ? 'papier prenom soiree-nom deja-vu' : 'papier prenom soiree-nom'}
              aria-label={dejaVu ? `${de}, déjà vu` : de}
              onClick={() => setEtape({ ecran: 'confirmation', nom: de })}
            >
              {de}
              {dejaVu && <span aria-hidden="true"> ✓</span>}
            </button>
          )
        })}
      </div>
      <button className="bouton-discret" onClick={onQuitter}>
        Quitter le mode soirée
      </button>
    </div>
  )
}
