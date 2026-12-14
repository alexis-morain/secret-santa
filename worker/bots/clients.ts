import type { ActionBot, BoutonBot } from './types'

/**
 * Les clients de Telegram et de Discord. Injectables : en test et en dev, jamais une vraie requête
 * vers l'un ou l'autre (un faux client, ou rien). Les jetons sont des secrets du Worker
 * (`wrangler secret put`), jamais dans le dépôt ni dans les journaux.
 */

export interface ClientTelegram {
  /** Envoie un message ; `messageId` quand il est parti. */
  envoyer(
    chat: string,
    texte: string,
    boutons?: BoutonBot[][],
    partie?: string,
  ): Promise<{ ok: boolean; messageId?: number }>
  editer(
    chat: string,
    messageId: string,
    texte: string,
    boutons: BoutonBot[][],
    partie: string,
  ): Promise<void>
  repondreCallback(id: string, texte?: string, alerte?: boolean): Promise<void>
  /** Le bot peut-il écrire en privé à cet utilisateur ? (Il doit avoir ouvert le bot : /start.) */
  peutEcrire(utilisateur: string): Promise<boolean>
}

export interface ClientDiscord {
  /** Message privé ; false si l'utilisateur refuse les messages privés. */
  envoyerMp(utilisateur: string, contenu: string): Promise<boolean>
}

type Appel = (url: string, init: RequestInit) => Promise<Response>

const clavierTelegram = (boutons: BoutonBot[][], partie: string) => ({
  inline_keyboard: boutons.map((ligne) =>
    ligne.map((b) => ({ text: b.libelle, callback_data: `ss:${partie}:${b.action}` })),
  ),
})

export function clientTelegram(
  jeton: string,
  appel: Appel = (u, i) => fetch(u, i),
): ClientTelegram {
  async function api(methode: string, corps: Record<string, unknown>) {
    try {
      const r = await appel(`https://api.telegram.org/bot${jeton}/${methode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(corps),
      })
      const json = (await r.json()) as { ok?: boolean; result?: { message_id?: number } }
      return { ok: r.ok && json.ok === true, resultat: json.result }
    } catch {
      return { ok: false, resultat: undefined }
    }
  }
  return {
    async envoyer(chat, texte, boutons, partie) {
      const r = await api('sendMessage', {
        chat_id: chat,
        text: texte,
        ...(boutons && partie && { reply_markup: clavierTelegram(boutons, partie) }),
      })
      return {
        ok: r.ok,
        ...(r.resultat?.message_id !== undefined && { messageId: r.resultat.message_id }),
      }
    },
    async editer(chat, messageId, texte, boutons, partie) {
      await api('editMessageText', {
        chat_id: chat,
        message_id: Number(messageId),
        text: texte,
        reply_markup: clavierTelegram(boutons, partie),
      })
    },
    async repondreCallback(id, texte, alerte) {
      await api('answerCallbackQuery', {
        callback_query_id: id,
        ...(texte && { text: texte, show_alert: alerte === true }),
      })
    },
    async peutEcrire(utilisateur) {
      return (await api('sendChatAction', { chat_id: utilisateur, action: 'typing' })).ok
    },
  }
}

const STYLES_DISCORD = { principal: 1, secondaire: 2, danger: 4 } as const

/** Les boutons d'un message Discord (lignes de composants, 5 boutons au plus par ligne). */
export function composantsDiscord(boutons: BoutonBot[][], partie: string) {
  return boutons.map((ligne) => ({
    type: 1,
    components: ligne.map((b) => ({
      type: 2,
      style: STYLES_DISCORD[b.style],
      label: b.libelle,
      custom_id: `ss:${partie}:${b.action satisfies ActionBot}`,
    })),
  }))
}

export function clientDiscord(jeton: string, appel: Appel = (u, i) => fetch(u, i)): ClientDiscord {
  const entetes = { Authorization: `Bot ${jeton}`, 'Content-Type': 'application/json' }
  return {
    async envoyerMp(utilisateur, contenu) {
      try {
        const canal = await appel('https://discord.com/api/v10/users/@me/channels', {
          method: 'POST',
          headers: entetes,
          body: JSON.stringify({ recipient_id: utilisateur }),
        })
        if (!canal.ok) return false
        const { id } = (await canal.json()) as { id?: string }
        if (!id) return false
        const message = await appel(`https://discord.com/api/v10/channels/${id}/messages`, {
          method: 'POST',
          headers: entetes,
          body: JSON.stringify({ content: contenu, allowed_mentions: { parse: [] } }),
        })
        return message.ok
      } catch {
        return false
      }
    },
  }
}

interface Fabriques {
  telegram?: (env: Env) => ClientTelegram
  discord?: (env: Env) => ClientDiscord
}
let injectes: Fabriques = {}

/** Pour les tests : impose des faux clients ; `{}` pour revenir aux vrais. */
export function definirClientsBots(f: Fabriques): void {
  injectes = f
}

export function clientTelegramPour(env: Env): ClientTelegram {
  return injectes.telegram?.(env) ?? clientTelegram(env.TELEGRAM_BOT_TOKEN ?? '')
}

export function clientDiscordPour(env: Env): ClientDiscord {
  return injectes.discord?.(env) ?? clientDiscord(env.DISCORD_BOT_TOKEN ?? '')
}
