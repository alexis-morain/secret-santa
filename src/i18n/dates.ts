export function formaterDateFr(date: string | undefined): string {
  if (!date) return 'Non précisée'
  const options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric' }
  return 'Le ' + new Date(date).toLocaleDateString('fr-FR', options)
}
