import { useId, type ComponentPropsWithoutRef, type ElementType, type ReactNode } from 'react'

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
