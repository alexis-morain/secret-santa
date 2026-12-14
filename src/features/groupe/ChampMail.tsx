import { Champ } from '../commun/ui'
import { useTextes } from '../../i18n/contexte'

/** L'adresse mail des rappels : facultative, dite sans détour (en clair pour l'envoi, effacée avec le groupe). */
export function ChampMail({ valeur, onChange }: { valeur: string; onChange: (v: string) => void }) {
  const t = useTextes().groupe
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
