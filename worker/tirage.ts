import { DurableObject } from 'cloudflare:workers'
import { egalEnTempsConstant } from './comparer'
import type { Echec, Resultat } from './groupe'

/**
 * Un Durable Object par tirage « lien court » : la liste des textes chiffrés de ses missions,
 * rangés par rang. Le serveur ne reçoit jamais les clés (elles restent dans les liens) et ne
 * connaît ni prénom ni paire : un texte seul est illisible. Comme pour les groupes, le schéma
 * n'est créé qu'à la création, donc sonder un id inconnu n'écrit rien.
 */

const JOUR = 86_400_000
/** 30 jours après la fin du jour de l'événement, ou 90 jours après la création sans date. */
const EFFACEMENT_APRES_EVENEMENT = 31 * JOUR
const EFFACEMENT_SANS_DATE = 90 * JOUR

const echec = (code: Echec['code']): Echec => ({ ok: false, code })

export class Tirage extends DurableObject<Env> {
  private sql = this.ctx.storage.sql

  private existe(): boolean {
    return (
      this.sql
        .exec("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'tirage'")
        .toArray().length > 0
    )
  }

  async creer(p: {
    empreinte: string
    missions: readonly string[]
    dateEvenement: string | null
  }): Promise<Resultat> {
    if (this.existe()) return echec('existe')
    const maintenant = Date.now()
    this.ctx.storage.transactionSync(() => {
      this.sql.exec(
        'CREATE TABLE tirage (cle INTEGER PRIMARY KEY CHECK (cle = 1), jeton TEXT NOT NULL, cree_le INTEGER NOT NULL)',
      )
      this.sql.exec('CREATE TABLE missions (rang INTEGER PRIMARY KEY, contenu TEXT NOT NULL)')
      this.sql.exec(
        'INSERT INTO tirage (cle, jeton, cree_le) VALUES (1, ?, ?)',
        p.empreinte,
        maintenant,
      )
      p.missions.forEach((contenu, rang) => {
        this.sql.exec('INSERT INTO missions (rang, contenu) VALUES (?, ?)', rang, contenu)
      })
    })
    const echeance =
      p.dateEvenement === null
        ? maintenant + EFFACEMENT_SANS_DATE
        : Date.parse(`${p.dateEvenement}T00:00:00Z`) + EFFACEMENT_APRES_EVENEMENT
    // Jamais de tirage sans date d'effacement : si l'alarme ne se pose pas, rien n'est gardé.
    try {
      await this.ctx.storage.setAlarm(echeance)
    } catch {
      await this.ctx.storage.deleteAll()
      return echec('alarme')
    }
    return { ok: true }
  }

  lire(rang: number): Resultat<{ mission: string }> {
    if (!this.existe()) return echec('introuvable')
    const ligne = this.sql
      .exec<{ contenu: string }>('SELECT contenu FROM missions WHERE rang = ?', rang)
      .toArray()[0]
    return ligne ? { ok: true, mission: ligne.contenu } : echec('introuvable')
  }

  async effacer(empreinte: string): Promise<Resultat> {
    if (!this.existe()) return echec('introuvable')
    const { jeton } = this.sql.exec<{ jeton: string }>('SELECT jeton FROM tirage').one()
    if (!(await egalEnTempsConstant(jeton, empreinte))) return echec('jeton')
    await this.ctx.storage.deleteAlarm()
    await this.ctx.storage.deleteAll()
    return { ok: true }
  }

  /** Effacement automatique : tout part, l'alarme comprise. */
  override async alarm(): Promise<void> {
    await this.ctx.storage.deleteAll()
  }
}
