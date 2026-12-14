/**
 * Rappels par mail du mode inscription : J-7 et J-1, à 8 h UTC (9 h ou 10 h à Paris).
 * Le mail ne contient ni prénom, ni cible, ni lien secret : il dit seulement que
 * l'événement approche et renvoie vers le lien personnel que l'inscrit a gardé.
 */

const JOUR = 86_400_000
const HEURE = 3_600_000

export type TypeRappel = 'j7' | 'j1'
export type LangueMail = 'fr' | 'en'

export interface EcheanceRappel {
  type: TypeRappel
  echeance: number
}

const AVANT: Record<TypeRappel, number> = { j7: 7 * JOUR, j1: 1 * JOUR }

/** Les rappels encore à venir pour cette date d'événement (aucun sans date). */
export function echeancesRappels(
  dateEvenement: string | null,
  maintenant: number,
): EcheanceRappel[] {
  if (dateEvenement === null) return []
  const midi = Date.parse(`${dateEvenement}T00:00:00Z`)
  return (['j7', 'j1'] as const)
    .map((type) => ({ type, echeance: midi - AVANT[type] + 8 * HEURE }))
    .filter((e) => e.echeance > maintenant)
}

/** La prochaine alarme : le premier rappel en attente, jamais après l'effacement. */
export function prochaineAlarme(attente: readonly EcheanceRappel[], effacement: number): number {
  return Math.min(effacement, ...attente.map((e) => e.echeance))
}

export interface Mail {
  sujet: string
  texte: string
}

const TEXTES = {
  fr: {
    sujet: { j7: 'Ton Secret Santa a lieu dans 7 jours', j1: 'Ton Secret Santa a lieu demain' },
    quand: { j7: 'dans 7 jours', j1: 'demain' },
    locale: 'fr-FR',
    corps: (quand: string, date: string, lien: string) =>
      `Bonjour,\n\nTon Secret Santa a lieu ${quand}, le ${date}.\n\nOuvre ton lien personnel, celui que tu as gardé à ton inscription, pour retrouver ta cible et, si tu veux, écrire à ton Santa ou à ta cible. Ce mail ne contient ni ta cible ni ton lien : le lien contient la clé qui ouvre ton papier, et personne d’autre que toi ne l’a.\n\nTu ne veux plus de rappels ? Un clic suffit :\n${lien}\n\nSecret Santa`,
  },
  en: {
    sujet: { j7: 'Your Secret Santa is in 7 days', j1: 'Your Secret Santa is tomorrow' },
    quand: { j7: 'in 7 days', j1: 'tomorrow' },
    locale: 'en-GB',
    corps: (quand: string, date: string, lien: string) =>
      `Hello,\n\nYour Secret Santa is ${quand}, on ${date}.\n\nOpen your personal link, the one you kept when you signed up, to find your target and, if you like, write to your Santa or your target. This email contains neither your target nor your link: the link holds the key that opens your note, and nobody but you has it.\n\nNo more reminders? One click is enough:\n${lien}\n\nSecret Santa`,
  },
} as const

export function composerRappel(p: {
  type: TypeRappel
  langue: LangueMail
  dateEvenement: string
  lienDesinscription: string
}): Mail {
  const t = TEXTES[p.langue]
  const date = new Date(`${p.dateEvenement}T00:00:00Z`).toLocaleDateString(t.locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
  return { sujet: t.sujet[p.type], texte: t.corps(t.quand[p.type], date, p.lienDesinscription) }
}
