import type { EtatCopie } from './useCopie'

/** Le retour d'une copie : annoncé aux lecteurs d'écran ; en cas d'échec, le texte entier à sélectionner. */
export function RetourCopie({
  etat,
  valeur,
  textes,
}: {
  etat: EtatCopie
  valeur: string
  textes: { copie: string; impossible: string }
}) {
  return (
    <>
      <p className="retour-copie" role="status">
        {etat === 'copie' ? textes.copie : ''}
      </p>
      {etat === 'echec' && (
        <label className="retour-copie">
          {textes.impossible}
          <input readOnly value={valeur} onFocus={(e) => e.target.select()} />
        </label>
      )}
    </>
  )
}
