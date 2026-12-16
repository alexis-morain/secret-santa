/** Ce que l'organisateur dit de l'échange : affiché à chaque participant. */
export interface Evenement {
  date: string
  lieu: string
  budget: string
  notes: string
}

/** Ce que lit un participant en ouvrant son lien. `de` absent des liens de 2025. */
export interface Mission extends Partial<Evenement> {
  de?: string
  pour: string
  /** Idée de cadeau ou lien de liste pour la cible, saisie par l'organisateur. */
  envie?: string
  /** Quelqu'un est arrivé après le tirage : la cible de ce lien a changé. Les anciennes versions ignorent le champ. */
  changee?: boolean
}

export function estMission(valeur: unknown): valeur is Mission {
  if (typeof valeur !== 'object' || valeur === null) return false
  const v = valeur as Record<string, unknown>
  if (typeof v.pour !== 'string') return false
  if (v.changee !== undefined && typeof v.changee !== 'boolean') return false
  return ['de', 'date', 'lieu', 'budget', 'notes', 'envie'].every(
    (champ) => v[champ] === undefined || typeof v[champ] === 'string',
  )
}
