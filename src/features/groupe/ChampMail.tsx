import { useState } from 'react'
import { Champ } from '../commun/ui'
import { useTextesGroupe } from './textesGroupe'
import { rappelsPossibles } from '../../domain/rappels'

/** L'adresse mail des rappels : facultative, dite sans détour (en clair pour l'envoi, effacée avec le groupe). */
export function ChampMail({
  valeur,
  onChange,
  dateEvenement,
}: {
  valeur: string
  onChange: (v: string) => void
  /** Date de l'événement : sans rappel possible (pas de date, trop proche), le champ n'est pas offert. */
  dateEvenement?: string | null
}) {
  const t = useTextesGroupe().groupe
  const [maintenant] = useState(() => Date.now())
  if (dateEvenement !== undefined && rappelsPossibles(dateEvenement, maintenant).aucun) {
    return (
      <p className="aide">{dateEvenement === null ? t.rappelsSansDate : t.rappelsTropProche}</p>
    )
  }
  return (
    <Champ etiquette={t.mailEtiquette} aide={t.mailAide}>
      {(props) => (
        <input
          {...props}
          type="email"
          autoComplete="email"
          maxLength={254}
          placeholder={t.mailExemple}
          value={valeur}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </Champ>
  )
}
