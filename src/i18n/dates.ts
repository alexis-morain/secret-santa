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

/**
 * « 2026-12-24 » → « Le 24 décembre 2026 ». Lu tel quel, sans passer par
 * Date : un téléphone à l'heure de Los Angeles afficherait sinon le 23.
 */
export function formaterDateFr(date: string | undefined): string {
  const parties = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date ?? '')
  const mois = MOIS[Number(parties?.[2]) - 1]
  if (!parties || !mois) return 'Non précisée'
  const jour = Number(parties[3])
  return `Le ${jour === 1 ? '1er' : jour} ${mois} ${parties[1]}`
}
