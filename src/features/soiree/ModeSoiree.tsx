import { useEffect, useRef, useState } from 'react'
import type { Evenement } from '../../domain/evenement'
import { InfosEvenement } from '../commun/InfosEvenement'
import { marquerVu, type TirageFait } from '../organisateur/groupe'
import { Envie } from '../commun/Envie'
import { PapierRevele } from '../commun/PapierRevele'
import { Bouton, Papier } from '../commun/ui'
import { useTextes } from '../../i18n/contexte'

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
  const { soiree: t, revelation } = useTextes()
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
          {t.question(etape.nom)}
        </h1>
        {dejaVu && <p className="aide">{t.dejaVu(etape.nom)}</p>}
        <Bouton
          variante="principal"
          onClick={() => setEtape({ ecran: 'revelation', nom: etape.nom })}
        >
          {t.oui}
        </Bouton>
        <Bouton variante="discret" onClick={() => setEtape({ ecran: 'liste' })}>
          {t.non}
        </Bouton>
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
          {t.tuOffres(etape.nom)}
        </h1>
        {tirage.changes?.includes(etape.nom) && <p className="aide">{revelation.changee}</p>}
        <PapierRevele>
          <div className="nom-cible" data-testid="cible">
            {paire?.pour}
          </div>
        </PapierRevele>
        <Envie texte={paire?.envie} />
        <InfosEvenement evenement={evenement} />
        <Bouton variante="principal" onClick={vuEtCache}>
          {t.cacher}
        </Bouton>
      </div>
    )
  }

  return (
    <div className="soiree">
      <h1 ref={titre} tabIndex={-1} className="soiree-titre">
        {t.titre}
      </h1>
      {vus < total ? (
        <p className="aide">{t.aide}</p>
      ) : (
        <p className="soiree-fin" role="status">
          {t.fin}
        </p>
      )}
      <p className="compteur" aria-live="polite">
        {t.compteur(vus, total)}
      </p>
      <div className="soiree-noms">
        {tirage.paires.map(({ de }) => {
          const dejaVu = tirage.vus.includes(de)
          return (
            <Papier
              as="button"
              type="button"
              key={de}
              className={dejaVu ? 'prenom soiree-nom deja-vu' : 'prenom soiree-nom'}
              aria-label={dejaVu ? t.dejaVuEtiquette(de) : de}
              onClick={() => setEtape({ ecran: 'confirmation', nom: de })}
            >
              {de}
              {dejaVu && <span aria-hidden="true"> ✓</span>}
            </Papier>
          )
        })}
      </div>
      <Bouton variante="discret" onClick={onQuitter}>
        {t.quitter}
      </Bouton>
    </div>
  )
}
