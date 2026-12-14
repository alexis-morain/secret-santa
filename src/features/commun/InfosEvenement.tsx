import type { Evenement } from '../../domain/evenement'
import { useTextes } from '../../i18n/contexte'

/** Date, lieu, budget et notes, tels que chaque participant les voit avec sa cible. */
export function InfosEvenement({ evenement }: { evenement: Partial<Evenement> }) {
  const { evenement: t } = useTextes()
  return (
    <dl className="infos-event">
      <dt>{t.date}</dt>
      <dd>{t.formaterDate(evenement.date)}</dd>
      <dt>{t.lieu}</dt>
      <dd>{evenement.lieu || t.lieuVide}</dd>
      <dt>{t.budget}</dt>
      <dd>{evenement.budget || t.budgetVide}</dd>
      {evenement.notes && (
        <>
          <dt>{t.notes}</dt>
          <dd className="infos-notes-texte">{evenement.notes}</dd>
        </>
      )}
    </dl>
  )
}
