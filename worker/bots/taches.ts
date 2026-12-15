import type { Context } from 'hono'

/**
 * Le travail lourd d'un bot (messages privés, mises à jour) part après la réponse : Discord coupe
 * l'attente à 3 s et Telegram réessaie un webhook lent. `waitUntil` laisse le Worker finir ; la liste
 * sert aux tests, qui attendent la fin du travail avant de vérifier.
 */
const enCours = new Set<Promise<unknown>>()

export function planifier(c: Context, travail: Promise<unknown>): void {
  const sansErreur = travail.catch(() => {
    // Aucun détail : le travail d'un bot manipule des prénoms.
    console.error(JSON.stringify({ message: 'erreur-bot-tache' }))
  })
  enCours.add(sansErreur)
  void sansErreur.finally(() => enCours.delete(sansErreur))
  c.executionCtx.waitUntil(sansErreur)
}

/** Pour les tests : attend que tout le travail planifié soit fini. */
export async function attendreTaches(): Promise<void> {
  while (enCours.size > 0) await Promise.all([...enCours])
}
