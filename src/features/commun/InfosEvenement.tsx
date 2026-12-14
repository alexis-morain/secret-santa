import type { Evenement } from '../../domain/evenement'
import { formaterDateFr } from '../../i18n/dates'

/** Date, lieu, budget et notes, tels que chaque participant les voit avec sa cible. */
export function InfosEvenement({ evenement }: { evenement: Partial<Evenement> }) {
  return (
    <dl className="infos-event">
      <dt>Date</dt>
      <dd>{formaterDateFr(evenement.date)}</dd>
      <dt>Lieu</dt>
      <dd>{evenement.lieu || 'Surprise'}</dd>
      <dt>Budget</dt>
      <dd>{evenement.budget || 'Libre'}</dd>
      {evenement.notes && (
        <>
          <dt>Notes</dt>
          <dd className="infos-notes-texte">{evenement.notes}</dd>
        </>
      )}
    </dl>
  )
}
