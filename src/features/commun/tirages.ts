/** Client de l'API des liens courts (voir docs/protocole.md). Il n'envoie que des textes chiffrés. */

export class ErreurTirages extends Error {
  constructor(
    /** `introuvable` : lien effacé ou inconnu. `injoignable` : réseau, panne, limite. `refuse` : requête rejetée. `complet` : plus de place pour un ajout. */
    readonly code: 'introuvable' | 'injoignable' | 'refuse' | 'complet',
  ) {
    super(code)
  }
}

type Appel = (url: string, init: RequestInit) => Promise<Response>

/** Au-delà, on n'attend plus : publication → liens longs, ouverture → « Réessayer ». */
export const DELAIS_PAR_DEFAUT = { publier: 8000, lire: 10_000, supprimer: 8000, ajouter: 8000 }

export function creerClientTirages(
  appel: Appel = (u, i) => fetch(u, i),
  base = `${import.meta.env.BASE_URL}api`,
  delais = DELAIS_PAR_DEFAUT,
) {
  async function requete(url: string, init: RequestInit, delai: number): Promise<Response> {
    try {
      // Le signal couvre aussi la lecture du corps de la réponse.
      return await appel(`${base}${url}`, { ...init, signal: AbortSignal.timeout(delai) })
    } catch {
      throw new ErreurTirages('injoignable')
    }
  }

  return {
    /** Publie les textes chiffrés d'un tirage (rang = place dans la liste). Lève ErreurTirages. */
    async publier(
      missions: readonly string[],
      dateEvenement?: string,
      turnstile?: string,
    ): Promise<{ id: string; jetonSuppression: string }> {
      const r = await requete(
        '/tirages',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(turnstile && { 'X-Turnstile': turnstile }),
          },
          body: JSON.stringify({ missions, ...(dateEvenement && { dateEvenement }) }),
        },
        delais.publier,
      )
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
      const r = await requete(`/tirages/${id}/${rang.toString(36)}`, { method: 'GET' }, delais.lire)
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

    /**
     * Une personne arrive après le tirage : le texte du rang `rang` est remplacé, `nouvelle`
     * prend un rang neuf, rendu ici. Lève ErreurTirages : rien n'a changé côté serveur.
     */
    async ajouter(
      id: string,
      jeton: string,
      rang: number,
      remplace: string,
      nouvelle: string,
    ): Promise<number> {
      const r = await requete(
        `/tirages/${id}/ajout`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jeton}` },
          body: JSON.stringify({ rang, remplace, nouvelle }),
        },
        delais.ajouter,
      )
      if (r.status === 404) throw new ErreurTirages('introuvable')
      if (r.status >= 500 || r.status === 429) throw new ErreurTirages('injoignable')
      if (r.status === 409) throw new ErreurTirages('complet')
      if (!r.ok) throw new ErreurTirages('refuse')
      try {
        const json = (await r.json()) as { rang?: unknown }
        if (typeof json.rang === 'number' && Number.isInteger(json.rang)) return json.rang
      } catch {
        // Réponse illisible : traitée comme une panne.
      }
      throw new ErreurTirages('injoignable')
    },

    /**
     * Efface un tirage du serveur. true si c'est fait (ou s'il n'existait déjà plus), false si
     * le serveur n'a pas pu être joint ou a refusé : l'alarme du serveur efface de toute façon.
     */
    async supprimer(id: string, jeton: string): Promise<boolean> {
      try {
        const r = await requete(
          `/tirages/${id}`,
          { method: 'DELETE', headers: { Authorization: `Bearer ${jeton}` } },
          delais.supprimer,
        )
        return r.status === 204 || r.status === 404
      } catch {
        return false
      }
    },
  }
}

export type ClientTirages = ReturnType<typeof creerClientTirages>
