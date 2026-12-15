import { DurableObject } from 'cloudflare:workers'

/**
 * Le garde central des bots : un petit Durable Object (`central`) qui fait deux choses sans rien
 * garder de lisible. (1) Déduplique les mises à jour de Telegram, qui réessaie un webhook trop lent :
 * le même `update_id` ne doit jamais renvoyer des messages privés deux fois. (2) Compte les parties
 * lancées par utilisateur sur une fenêtre (les ratelimits de Workers ne vont pas jusqu'à l'heure).
 */

const JOUR = 86_400_000

export class GardeBots extends DurableObject<Env> {
  private sql = this.ctx.storage.sql

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    ctx.blockConcurrencyWhile(async () => {
      this.sql.exec('CREATE TABLE IF NOT EXISTS vus (cle TEXT PRIMARY KEY, vu_le INTEGER NOT NULL)')
      this.sql.exec(
        'CREATE TABLE IF NOT EXISTS creations (cle TEXT NOT NULL, cree_le INTEGER NOT NULL)',
      )
      this.sql.exec('CREATE INDEX IF NOT EXISTS creations_cle ON creations (cle)')
    })
  }

  /** true la première fois qu'une clé est vue, false ensuite (3 jours de mémoire). */
  async nouveau(cle: string): Promise<boolean> {
    const maintenant = Date.now()
    const deja = this.sql.exec('SELECT 1 FROM vus WHERE cle = ?', cle).toArray().length > 0
    if (deja) return false
    this.sql.exec('INSERT INTO vus (cle, vu_le) VALUES (?, ?)', cle, maintenant)
    await this.reveilAuPlusTard(maintenant + JOUR)
    return true
  }

  /** true et la création est comptée, ou false : déjà `max` créations dans la fenêtre. */
  async autoriserCreation(cle: string, max: number, fenetre: number): Promise<boolean> {
    const maintenant = Date.now()
    const { n } = this.sql
      .exec<{ n: number }>(
        'SELECT COUNT(*) AS n FROM creations WHERE cle = ? AND cree_le > ?',
        cle,
        maintenant - fenetre,
      )
      .one()
    if (n >= max) return false
    this.sql.exec('INSERT INTO creations (cle, cree_le) VALUES (?, ?)', cle, maintenant)
    await this.reveilAuPlusTard(maintenant + fenetre + 1000)
    return true
  }

  /**
   * Pose l'alarme de purge seulement s'il n'y en a pas déjà une plus proche : une alarme est unique,
   * la repousser à chaque appel l'empêcherait de sonner tant que le trafic continue.
   */
  private async reveilAuPlusTard(quand: number): Promise<void> {
    const prevue = await this.ctx.storage.getAlarm()
    if (prevue === null || prevue > quand) await this.ctx.storage.setAlarm(quand)
  }

  override async alarm(): Promise<void> {
    const maintenant = Date.now()
    this.sql.exec('DELETE FROM vus WHERE vu_le <= ?', maintenant - 3 * JOUR)
    this.sql.exec('DELETE FROM creations WHERE cree_le <= ?', maintenant - JOUR)
    const reste =
      this.sql
        .exec<{ n: number }>(
          'SELECT (SELECT COUNT(*) FROM vus) + (SELECT COUNT(*) FROM creations) AS n',
        )
        .one().n > 0
    if (reste) await this.ctx.storage.setAlarm(maintenant + JOUR)
  }
}
