import { useEffect, type CSSProperties, type ReactNode } from 'react'
import { Papier } from './ui'

const NOMBRE = 36
// Écart horizontal maximal : les confettis restent dans un écran de 360 px.
const ECART_MAX = 145

type Eclat = { dx: number; dy: number; tour: number; delai: number }

/** Pseudo-hasard fixe entre 0 et 1 : un éclat irrégulier, mais le même à chaque fois. */
function bruit(n: number) {
  const x = Math.sin(n * 12.9898) * 43758.5453
  return x - Math.floor(x)
}

function eclats(nombre = NOMBRE): Eclat[] {
  return Array.from({ length: nombre }, (_, i) => {
    const angle = ((i / nombre) * 360 + bruit(i) * 40) * (Math.PI / 180)
    const distance = 70 + bruit(i + 100) * 100
    const dx = Math.max(-ECART_MAX, Math.min(ECART_MAX, Math.cos(angle) * distance * 1.4))
    // Plutôt vers le haut : l'éclat monte, puis les papiers retombent.
    const dy = Math.sin(angle) * distance * 0.75 - 50
    return {
      dx: Math.round(dx),
      dy: Math.round(dy),
      tour: Math.round((bruit(i + 200) - 0.5) * 720),
      delai: Math.round(bruit(i + 300) * 140),
    }
  })
}

const TRAJETS = eclats()

function vibrer() {
  const reduit = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  if (!reduit && typeof navigator.vibrate === 'function') navigator.vibrate([14, 70, 22])
}

/** Le papier déplié qui montre la cible, avec un éclat de confettis, une seule fois. */
export function PapierRevele({ children }: { children: ReactNode }) {
  useEffect(() => {
    vibrer()
  }, [])
  return (
    <div className="glissiere">
      <Papier className="papier-revele">
        {children}
        <div className="confettis" aria-hidden="true">
          {TRAJETS.map((e, i) => (
            <span
              key={i}
              className={`confetti teinte-${i % 4}${i % 3 === 0 ? ' rond' : ''}`}
              style={
                {
                  '--dx': `${e.dx}px`,
                  '--dy': `${e.dy}px`,
                  '--tour': `${e.tour}deg`,
                  '--delai': `${e.delai}ms`,
                } as CSSProperties
              }
            />
          ))}
        </div>
      </Papier>
    </div>
  )
}
