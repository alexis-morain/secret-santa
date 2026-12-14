/** Client de l'API des liens courts (voir docs/protocole.md). Il n'envoie que des textes chiffrés. */

export class ErreurTirages extends Error {
  constructor(
    /** `introuvable` : lien effacé ou inconnu. `injoignable` : réseau, panne, limite. `refuse` : requête rejetée. */
    readonly code: 'introuvable' | 'injoignable' | 'refuse',
  ) {
    super(code)
  }
}

type Appel = (url: string, init: RequestInit) => Promise<Response>

export function creerClientTirages(
  appel: Appel = (u, i) => fetch(u, i),
  base = `${import.meta.env.BASE_URL}api`,
) {
  async function requete(url: string, init: RequestInit): Promise<Response> {
    try {
      return await appel(`${base}${url}`, init)
    } catch {
      throw new ErreurTirages('injoignable')
    }
  }

  return {
    /** Publie les textes chiffrés d'un tirage (rang = place dans la liste). Lève ErreurTirages. */
    async publier(
      missions: readonly string[],
      dateEvenement?: string,
    ): Promise<{ id: string; jetonSuppression: string }> {
      const r = await requete('/tirages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ missions, ...(dateEvenement && { dateEvenement }) }),
      })
      if (r.status >= 500 || r.status === 429) throw new ErreurTirages('injoignable')
      if (r.status !== 201) throw new ErreurTirages('refuse')
      try {
        const json = (await r.json()) as { id?: unknown; jetonSuppression?: unknown }
        if (typeof json.id === 'string' && typeof json.jetonSuppression === 'string') {
          return { id: json.id, jetonSuppression: json.jetonSuppression }
        }
      } catch {
        // Réponse illisible : traitée comme une panne.
      }
      throw new ErreurTirages('injoignable')
    },

    /** Le texte chiffré d'une mission. Lève ErreurTirages (introuvable ou injoignable). */
    async lire(id: string, rang: number): Promise<string> {
      const r = await requete(`/tirages/${id}/${rang.toString(36)}`, { method: 'GET' })
      if (r.status === 404) throw new ErreurTirages('introuvable')
      if (!r.ok) throw new ErreurTirages('injoignable')
      try {
        const json = (await r.json()) as { mission?: unknown }
        if (typeof json.mission === 'string') return json.mission
      } catch {
        // Réponse illisible : traitée comme une panne.
      }
      throw new ErreurTirages('injoignable')
    },

    /** Efface un tirage du serveur. Au mieux : l'alarme du serveur finira de toute façon le travail. */
    async supprimer(id: string, jeton: string): Promise<void> {
      try {
        await appel(`${base}/tirages/${id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${jeton}` },
        })
      } catch {
        // Hors ligne ou serveur en panne : rien à faire de plus.
      }
    },
  }
}

export type ClientTirages = ReturnType<typeof creerClientTirages>
