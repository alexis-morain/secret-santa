import type { ActionBot, BoutonBot } from './types'

/**
 * Les clients de Telegram et de Discord. Injectables : en test et en dev, jamais une vraie requête
 * vers l'un ou l'autre (un faux client, ou rien). Les jetons sont des secrets du Worker
 * (`wrangler secret put`), jamais dans le dépôt ni dans les journaux.
 */

/** Pourquoi un message privé ne part pas : fermé (jamais ouvert, bloqué) ou erreur passagère. */
export type EchecEnvoi = 'ferme' | 'erreur'
export type ResultatEnvoi = { ok: true } | { ok: false; raison: EchecEnvoi }

export interface OptionsEnvoi {
  boutons?: BoutonBot[][]
  partie?: string
  /** Telegram : le sujet (topic) du groupe. */
  fil?: string | null
}

export interface ClientTelegram {
  /** Envoie un message ; `messageId` quand il est parti. */
  envoyer(
    chat: string,
    texte: string,
    options?: OptionsEnvoi,
  ): Promise<ResultatEnvoi & { messageId?: number }>
  editer(
    chat: string,
    messageId: string,
    texte: string,
    boutons: BoutonBot[][],
    partie: string,
  ): Promise<void>
  repondreCallback(id: string, texte?: string, alerte?: boolean): Promise<void>
  /**
   * Le bot peut-il écrire en privé à cet utilisateur ? `ferme` : 403, il n'a jamais ouvert le bot (ou
   * l'a bloqué) ; `limite` : 429 ou panne, à réessayer sans accuser personne.
   */
  acces(utilisateur: string): Promise<'ok' | 'ferme' | 'limite'>
  /** Administrateur ou créateur du groupe ? */
  estAdmin(chat: string, utilisateur: string): Promise<boolean>
}

export interface ClientDiscord {
  /** Message privé ; `ferme` si l'utilisateur n'accepte pas les messages privés (code 50007). */
  envoyerMp(utilisateur: string, contenu: string): Promise<ResultatEnvoi>
  /** Met à jour la réponse d'une interaction déjà acquittée (webhook de suivi, message d'origine). */
  mettreAJour(
    applicationId: string,
    jetonInteraction: string,
    corps: { content: string; components: unknown[]; allowed_mentions: { parse: string[] } },
  ): Promise<void>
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
      const json = (await r.json()) as {
        ok?: boolean
        error_code?: number
        result?: { message_id?: number; status?: string }
      }
      return {
        ok: r.ok && json.ok === true,
        code: json.error_code ?? r.status,
        resultat: json.result,
      }
    } catch {
      return { ok: false, code: 0, resultat: undefined }
    }
  }
  return {
    async envoyer(chat, texte, options = {}) {
      const r = await api('sendMessage', {
        chat_id: chat,
        text: texte,
        ...(options.fil && { message_thread_id: Number(options.fil) }),
        ...(options.boutons &&
          options.partie && { reply_markup: clavierTelegram(options.boutons, options.partie) }),
      })
      if (!r.ok) return { ok: false, raison: r.code === 403 ? 'ferme' : 'erreur' }
      return {
        ok: true,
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
    async acces(utilisateur) {
      const r = await api('sendChatAction', { chat_id: utilisateur, action: 'typing' })
      if (r.ok) return 'ok'
      return r.code === 403 || r.code === 400 ? 'ferme' : 'limite'
    },
    async estAdmin(chat, utilisateur) {
      const r = await api('getChatMember', { chat_id: chat, user_id: Number(utilisateur) })
      return r.ok && ['creator', 'administrator'].includes(r.resultat?.status ?? '')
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
        if (!canal.ok) return { ok: false, raison: canal.status === 403 ? 'ferme' : 'erreur' }
        const { id } = (await canal.json()) as { id?: string }
        if (!id) return { ok: false, raison: 'erreur' }
        const message = await appel(`https://discord.com/api/v10/channels/${id}/messages`, {
          method: 'POST',
          headers: entetes,
          body: JSON.stringify({ content: contenu, allowed_mentions: { parse: [] } }),
        })
        if (message.ok) return { ok: true }
        // 50007 : « Cannot send messages to this user » (messages privés fermés).
        const detail = (await message.json().catch(() => ({}))) as { code?: number }
        return {
          ok: false,
          raison: detail.code === 50007 || message.status === 403 ? 'ferme' : 'erreur',
        }
      } catch {
        return { ok: false, raison: 'erreur' }
      }
    },
    async mettreAJour(applicationId, jetonInteraction, corps) {
      try {
        await appel(
          `https://discord.com/api/v10/webhooks/${applicationId}/${jetonInteraction}/messages/@original`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(corps),
          },
        )
      } catch {
        // Le message public garde son ancien état : un nouvel appui le remet à jour.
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
