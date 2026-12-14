/**
 * Les bots Telegram et Discord, côté site : seulement de quoi les ajouter. Leurs identifiants
 * publics sont des variables du Worker, lues dans `GET /api/config` : tant que les bots ne sont pas
 * créés, elles sont vides et la page ne montre aucun lien.
 */

export interface ConfigBots {
  telegram: string | null
  discord: string | null
}

export const lienTelegram = (nom: unknown): string | null =>
  typeof nom === 'string' && /^[A-Za-z0-9_]{5,32}$/.test(nom) ? `https://t.me/${nom}` : null

export const lienDiscord = (id: unknown): string | null =>
  typeof id === 'string' && /^\d{5,25}$/.test(id)
    ? `https://discord.com/oauth2/authorize?client_id=${id}&scope=bot%20applications.commands&permissions=0`
    : null

/** Les liens d'ajout disponibles ; rien (null) si le serveur ne répond pas ou si aucun bot n'existe. */
export async function lireBots(base = `${import.meta.env.BASE_URL}api`): Promise<ConfigBots> {
  try {
    const r = await fetch(`${base}/config`)
    const json = (await r.json()) as { telegram?: unknown; discord?: unknown }
    if (!r.ok) return { telegram: null, discord: null }
    return { telegram: lienTelegram(json.telegram), discord: lienDiscord(json.discord) }
  } catch {
    return { telegram: null, discord: null }
  }
}
