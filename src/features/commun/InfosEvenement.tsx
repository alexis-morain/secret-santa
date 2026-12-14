import type { Evenement } from '../../domain/evenement'
import { formaterDateFr } from '../../i18n/dates'

/** Date, lieu, budget et notes, tels que chaque participant les voit avec sa cible. */
export function InfosEvenement({ evenement }: { evenement: Partial<Evenement> }) {
  return (
    <div className="infos-event">
      <p>
        <strong>
          <span className="emoji" aria-hidden="true">
            📅
          </span>{' '}
          Date :
        </strong>{' '}
        {formaterDateFr(evenement.date)}
      </p>
      <p>
        <strong>
          <span className="emoji" aria-hidden="true">
            📍
          </span>{' '}
          Lieu :
        </strong>{' '}
        {evenement.lieu || 'Surprise'}
      </p>
      <p>
        <strong>
          <span className="emoji" aria-hidden="true">
            💰
          </span>{' '}
          Budget :
        </strong>{' '}
        {evenement.budget || 'Libre'}
      </p>

      {evenement.notes && (
        <div className="infos-notes">
          <p>
            <strong>
              <span className="emoji" aria-hidden="true">
                📝
              </span>{' '}
              Notes :
            </strong>
          </p>
          <p className="infos-notes-texte">{evenement.notes}</p>
        </div>
      )}
    </div>
  )
}
