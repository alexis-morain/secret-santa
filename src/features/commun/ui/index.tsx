import {
  useId,
  useLayoutEffect,
  useRef,
  type ComponentPropsWithoutRef,
  type CSSProperties,
  type ElementType,
  type ReactNode,
} from 'react'

type Variante = 'principal' | 'secondaire' | 'discret' | 'danger'

type BoutonProps = { variante: Variante; className?: string } & (
  | ({ href?: undefined } & ComponentPropsWithoutRef<'button'>)
  | ({ href: string } & ComponentPropsWithoutRef<'a'>)
)

/** Bouton, ou lien qui en a l'air quand il mène ailleurs. */
export function Bouton({ variante, className, ...props }: BoutonProps) {
  const classes = ['bouton', `bouton-${variante}`, className].filter(Boolean).join(' ')
  if (props.href !== undefined) return <a {...props} className={classes} />
  const { type = 'button', ...reste } = props as ComponentPropsWithoutRef<'button'>
  return <button type={type} {...reste} className={classes} />
}

type PapierProps<T extends ElementType> = {
  as?: T
  className?: string
} & Omit<ComponentPropsWithoutRef<T>, 'as' | 'className'>

/** La pièce signature : un petit papier posé, avec son pli. */
export function Papier<T extends ElementType = 'div'>({ as, className, ...props }: PapierProps<T>) {
  const Element: ElementType = as ?? 'div'
  return <Element {...props} className={['papier', className].filter(Boolean).join(' ')} />
}

interface ChampProps {
  etiquette: ReactNode
  aide?: ReactNode
  erreur?: ReactNode
  children: (props: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: true }) => ReactNode
}

/** Étiquette visible, aide et erreur reliées au champ pour les lecteurs d'écran. */
export function Champ({ etiquette, aide, erreur, children }: ChampProps) {
  const id = useId()
  const idAide = aide ? `${id}-aide` : undefined
  const idErreur = erreur ? `${id}-erreur` : undefined
  const decrit = [idAide, idErreur].filter(Boolean).join(' ')
  return (
    <div className="champ">
      <label htmlFor={id}>{etiquette}</label>
      {children({
        id,
        ...(decrit && { 'aria-describedby': decrit }),
        ...(erreur ? { 'aria-invalid': true as const } : {}),
      })}
      {aide && (
        <span id={idAide} className="champ-aide">
          {aide}
        </span>
      )}
      {erreur && (
        <span id={idErreur} className="message-erreur" role="alert">
          {erreur}
        </span>
      )}
    </div>
  )
}

interface PlancheProps {
  image: { src: string; width: number; height: number }
  alt: string
  className?: string
  /** Visible au premier écran : pas de chargement différé. */
  prioritaire?: boolean
}

/** Une image collée sur un carton ivoire, comme les planches d'un album. */
export function Planche({ image, alt, className, prioritaire }: PlancheProps) {
  return (
    <figure className={['planche', className].filter(Boolean).join(' ')}>
      <img
        src={image.src}
        width={image.width}
        height={image.height}
        alt={alt}
        decoding="async"
        {...(prioritaire ? { fetchPriority: 'high' as const } : { loading: 'lazy' as const })}
      />
    </figure>
  )
}

type ReveleProps<T extends ElementType> = {
  as?: T
  className?: string
  /** Rang dans la suite d'entrées d'une section : 80 ms de décalage par rang. */
  rang?: number
} & Omit<ComponentPropsWithoutRef<T>, 'as' | 'className'>

/**
 * Entrée à l'arrivée dans l'écran, une seule fois. Un bloc déjà visible ne bouge pas
 * (le texte du premier écran a sa propre entrée) ; sans IntersectionObserver, rien n'est caché.
 */
export function Revele<T extends ElementType = 'div'>({
  as,
  className,
  rang = 0,
  style,
  ...props
}: ReveleProps<T>) {
  const Element: ElementType = as ?? 'div'
  const ref = useRef<HTMLElement>(null)

  // Les classes sont posées sur l'élément, pas dans l'état : le rendu ne change pas, seul le style.
  useLayoutEffect(() => {
    const element = ref.current
    if (!element || typeof IntersectionObserver === 'undefined') return
    if (element.getBoundingClientRect().top < window.innerHeight) return
    element.classList.add('attente')
    const observateur = new IntersectionObserver(
      ([entree]) => {
        if (entree?.isIntersecting) {
          element.classList.replace('attente', 'vu')
          observateur.disconnect()
        }
      },
      { rootMargin: '0px 0px -8% 0px' },
    )
    observateur.observe(element)
    return () => observateur.disconnect()
  }, [])

  return (
    <Element
      {...props}
      ref={ref}
      style={{ ...(style as CSSProperties), '--rang': rang } as CSSProperties}
      className={['revele', className].filter(Boolean).join(' ')}
    />
  )
}
