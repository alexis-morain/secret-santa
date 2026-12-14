/** Ce que l'organisateur dit de l'échange : affiché à chaque participant. */
export interface Evenement {
  date: string
  lieu: string
  budget: string
  notes: string
}

/** Ce que lit un participant en ouvrant son lien. */
export interface Mission extends Partial<Evenement> {
  pour: string
}
