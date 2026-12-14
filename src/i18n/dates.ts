const MOIS = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
]

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

function lire(date: string | undefined) {
  const parties = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date ?? '')
  const mois = Number(parties?.[2]) - 1
  if (!parties || mois < 0 || mois > 11) return null
  return { annee: parties[1] ?? '', mois, jour: Number(parties[3]) }
}

/** « 2026-12-24 » → « 24 December 2026 » (anglais britannique, comme le reste). */
export function formaterDateEn(date: string | undefined): string {
  const d = lire(date)
  return d ? `${d.jour} ${MONTHS[d.mois] ?? ''} ${d.annee}` : 'Not set yet'
}

/**
 * « 2026-12-24 » → « Le 24 décembre 2026 ». Lu tel quel, sans passer par
 * Date : un téléphone à l'heure de Los Angeles afficherait sinon le 23.
 */
export function formaterDateFr(date: string | undefined): string {
  const d = lire(date)
  if (!d) return 'Non précisée'
  return `Le ${d.jour === 1 ? '1er' : d.jour} ${MOIS[d.mois] ?? ''} ${d.annee}`
}
