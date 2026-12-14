/**
 * Calendrier des rappels par mail du mode inscription : J-7 et J-1, à 9 h à Paris.
 * Pur (aucune dépendance) : le Worker s'en sert pour programmer l'alarme, l'interface pour dire
 * à l'inscrit ce qu'il peut encore attendre.
 */

export type TypeRappel = 'j7' | 'j1'

export interface EcheanceRappel {
  type: TypeRappel
  echeance: number
}

const JOUR = 86_400_000
const JOURS_AVANT: Record<TypeRappel, number> = { j7: 7, j1: 1 }

const HEURE_A_PARIS = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Paris',
  hour: 'numeric',
  hourCycle: 'h23',
})

/** 9 h, heure de Paris, ce jour-là : 8 h UTC en hiver, 7 h UTC en été. */
export function neufHeuresParis(date: string): number {
  const minuit = Date.parse(`${date}T00:00:00Z`)
  const heureA = (utc: number) =>
    Number(HEURE_A_PARIS.formatToParts(new Date(utc)).find((p) => p.type === 'hour')?.value)
  const huit = minuit + 8 * 3_600_000
  return heureA(huit) === 9 ? huit : huit - 3_600_000
}

const moinsJours = (date: string, jours: number): string =>
  new Date(Date.parse(`${date}T00:00:00Z`) - jours * JOUR).toISOString().slice(0, 10)

/** Les rappels encore à venir pour cette date d'événement (aucun sans date). */
export function echeancesRappels(
  dateEvenement: string | null,
  maintenant: number,
): EcheanceRappel[] {
  if (dateEvenement === null) return []
  return (['j7', 'j1'] as const)
    .map((type) => ({
      type,
      echeance: neufHeuresParis(moinsJours(dateEvenement, JOURS_AVANT[type])),
    }))
    .filter((e) => e.echeance > maintenant)
}

/** Ce que l'inscrit peut encore attendre : les deux rappels, seulement la veille, ou aucun. */
export function rappelsPossibles(
  dateEvenement: string | null,
  maintenant: number,
): { j7: boolean; j1: boolean; aucun: boolean } {
  const types = echeancesRappels(dateEvenement, maintenant).map((e) => e.type)
  return { j7: types.includes('j7'), j1: types.includes('j1'), aucun: types.length === 0 }
}
