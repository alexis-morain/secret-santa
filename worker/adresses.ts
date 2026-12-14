import { DurableObject } from 'cloudflare:workers'

/**
 * Plafond global par adresse mail : au plus 3 mails de confirmation par adresse et par 24 h,
 * tous groupes confondus. Un seul objet central, qui ne garde que des empreintes salées
 * (SHA-256 de « sel + adresse en minuscules ») et l'heure de chaque envoi : jamais l'adresse.
 */

const HEURE = 3_600_000
export const FENETRE = 24 * HEURE
export const PLAFOND = 3

/**
 * Le sel est un secret du Worker (`SEL_ADRESSES`), sans valeur de repli : sans lui, une empreinte
 * se devinerait à partir de l'adresse seule. Absent, c'est une erreur (les routes mail répondent 500).
 */
export function selDe(env: Env): string {
  const sel = env.SEL_ADRESSES
  if (!sel) throw new Error('sel-adresses-absent')
  return sel
}

/** La même adresse, quelle que soit la casse ou les espaces autour, donne la même empreinte. */
export async function empreinteAdresse(mail: string, sel: string): Promise<string> {
  const condense = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`${sel}\u0000${mail.trim().toLowerCase()}`),
  )
  return [...new Uint8Array(condense)].map((o) => o.toString(16).padStart(2, '0')).join('')
}

export class Adresses extends DurableObject<Env> {
  private sql = this.ctx.storage.sql

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    ctx.blockConcurrencyWhile(async () => {
      this.sql.exec(
        'CREATE TABLE IF NOT EXISTS confirmations (empreinte TEXT NOT NULL, envoye_le INTEGER NOT NULL)',
      )
      this.sql.exec('CREATE INDEX IF NOT EXISTS par_empreinte ON confirmations (empreinte)')
    })
  }

  /** true et l'envoi est compté, ou false : trop de confirmations pour cette adresse sur 24 h. */
  async autoriser(empreinte: string): Promise<boolean> {
    const maintenant = Date.now()
    this.sql.exec('DELETE FROM confirmations WHERE envoye_le <= ?', maintenant - FENETRE)
    const { n } = this.sql
      .exec<{ n: number }>('SELECT COUNT(*) AS n FROM confirmations WHERE empreinte = ?', empreinte)
      .one()
    if (n >= PLAFOND) return false
    this.sql.exec(
      'INSERT INTO confirmations (empreinte, envoye_le) VALUES (?, ?)',
      empreinte,
      maintenant,
    )
    await this.ctx.storage.setAlarm(maintenant + FENETRE + 1000)
    return true
  }

  /** Les empreintes de plus de 24 h ne servent plus à rien : elles partent. */
  override async alarm(): Promise<void> {
    const maintenant = Date.now()
    this.sql.exec('DELETE FROM confirmations WHERE envoye_le <= ?', maintenant - FENETRE)
    const prochain = this.sql
      .exec<{ t: number | null }>('SELECT MIN(envoye_le) AS t FROM confirmations')
      .one().t
    if (prochain !== null) await this.ctx.storage.setAlarm(prochain + FENETRE + 1000)
  }
}
