import { DurableObject } from 'cloudflare:workers'
import { hasardCrypto } from '../src/domain/hasard'
import { tirer } from '../src/domain/tirage'
import { BORNES } from './validation'

/**
 * Un Durable Object par groupe (stockage SQLite). Il ne voit que des octets
 * chiffrés par le navigateur (prénoms, idées, événement, messages), des ids
 * opaques et des empreintes de jetons. Le Worker hache les jetons avant de les
 * lui passer : le jeton lui-même n'arrive jamais ici.
 */

const JOUR = 86_400_000
/** Effacement : 30 jours après la fin du jour de l'événement. */
const EFFACEMENT_APRES_EVENEMENT = 31 * JOUR
/** Sans date d'événement : 90 jours après la création. */
const EFFACEMENT_SANS_DATE = 90 * JOUR

export interface Reglages {
  messagerie: boolean
  maxParticipants: number
}

export type CodeEchec =
  | 'introuvable'
  | 'jeton'
  | 'existe'
  | 'complet'
  | 'deja-tire'
  | 'pas-tire'
  | 'termine'
  | 'tirage-impossible'
  | 'exclusion-inconnue'
  | 'trop-d-exclusions'
  | 'messagerie-desactivee'
  | 'cle-manquante'
  | 'cle-differente'
  | 'fil-vide'
  | 'fil-plein'
  | 'alarme'

export type Echec = { ok: false; code: CodeEchec; raison?: string }

export type Resultat<T = object> = ({ ok: true } & T) | Echec

const echec = (code: CodeEchec, raison?: string): Echec =>
  raison === undefined ? { ok: false, code } : { ok: false, code, raison }

export type Fil = 'donne' | 'recu'

export interface Message {
  n: number
  sens: 'santa' | 'cible'
  contenu: string
  creeLe: number
}

type LigneGroupe = {
  evenement: string
  date_evenement: string | null
  reglages: string
  jeton_organisateur: string
  cree_le: number
  tire: number
}

type LigneParticipant = {
  id: string
  jeton: string
  prenom: string
  idee: string | null
  cle_publique: string
  cible: string | null
}

/**
 * Les empreintes de jetons se comparent avec `!==`, donc pas à temps constant. Sans
 * risque : ce sont des SHA-256 de jetons de 256 bits, et un attaquant qui mesurerait
 * la durée n'apprend que des octets de l'empreinte, dont on ne remonte pas au jeton.
 */
export class Groupe extends DurableObject<Env> {
  private sql = this.ctx.storage.sql

  // Le schéma n'est créé qu'à la création du groupe : sonder un id inconnu n'écrit rien.
  private existe(): boolean {
    return (
      this.sql
        .exec("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'groupe'")
        .toArray().length > 0
    )
  }

  private groupe(): LigneGroupe | null {
    if (!this.existe()) return null
    return this.sql.exec<LigneGroupe>('SELECT * FROM groupe').toArray()[0] ?? null
  }

  private participant(empreinte: string): LigneParticipant | null {
    return (
      this.sql
        .exec<LigneParticipant>('SELECT * FROM participants WHERE jeton = ?', empreinte)
        .toArray()[0] ?? null
    )
  }

  /** Le jour de l'événement est passé : plus de changement possible. */
  private termine(g: LigneGroupe): boolean {
    return (
      g.date_evenement !== null && Date.now() >= Date.parse(`${g.date_evenement}T00:00:00Z`) + JOUR
    )
  }

  /** Dernier numéro du fil rangé sous cette cible, 0 s'il est vide. */
  private dernierNumero(cible: string | null): number {
    if (cible === null) return 0
    return this.sql
      .exec<{ n: number }>('SELECT COALESCE(MAX(n), 0) AS n FROM messages WHERE cible = ?', cible)
      .one().n
  }

  private nombreParticipants(): number {
    return this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM participants').one().n
  }

  async creer(p: {
    empreinteOrganisateur: string
    evenement: string
    dateEvenement: string | null
    reglages: Reglages
  }): Promise<Resultat> {
    if (this.existe()) return echec('existe')
    const maintenant = Date.now()
    this.ctx.storage.transactionSync(() => {
      this.sql.exec(`
        CREATE TABLE groupe (
          cle INTEGER PRIMARY KEY CHECK (cle = 1),
          evenement TEXT NOT NULL,
          date_evenement TEXT,
          reglages TEXT NOT NULL,
          jeton_organisateur TEXT NOT NULL,
          cree_le INTEGER NOT NULL,
          tire INTEGER NOT NULL DEFAULT 0
        )`)
      this.sql.exec(`
        CREATE TABLE participants (
          id TEXT PRIMARY KEY,
          jeton TEXT NOT NULL UNIQUE,
          prenom TEXT NOT NULL,
          idee TEXT,
          cle_publique TEXT NOT NULL,
          cible TEXT,
          cree_le INTEGER NOT NULL
        )`)
      this.sql.exec(`
        CREATE TABLE exclusions (
          de TEXT NOT NULL,
          pour TEXT NOT NULL,
          PRIMARY KEY (de, pour)
        )`)
      this.sql.exec(`
        CREATE TABLE fils (
          cible TEXT PRIMARY KEY,
          cle_santa TEXT NOT NULL
        )`)
      this.sql.exec(`
        CREATE TABLE messages (
          cible TEXT NOT NULL,
          n INTEGER NOT NULL,
          sens TEXT NOT NULL CHECK (sens IN ('santa', 'cible')),
          contenu TEXT NOT NULL,
          cree_le INTEGER NOT NULL,
          PRIMARY KEY (cible, n)
        )`)
      this.sql.exec(
        'INSERT INTO groupe (cle, evenement, date_evenement, reglages, jeton_organisateur, cree_le) VALUES (1, ?, ?, ?, ?, ?)',
        p.evenement,
        p.dateEvenement,
        JSON.stringify(p.reglages),
        p.empreinteOrganisateur,
        maintenant,
      )
    })
    const echeance =
      p.dateEvenement === null
        ? maintenant + EFFACEMENT_SANS_DATE
        : Date.parse(`${p.dateEvenement}T00:00:00Z`) + EFFACEMENT_APRES_EVENEMENT
    // Jamais de groupe sans date d'effacement : si l'alarme ne se pose pas, rien n'est gardé.
    try {
      await this.ctx.storage.setAlarm(echeance)
    } catch {
      await this.ctx.storage.deleteAll()
      return echec('alarme')
    }
    return { ok: true }
  }

  rejoindre(p: {
    id: string
    empreinte: string
    prenom: string
    idee: string | null
    clePublique: string
  }): Resultat {
    const g = this.groupe()
    if (!g) return echec('introuvable')
    if (g.tire) return echec('deja-tire')
    const reglages = JSON.parse(g.reglages) as Reglages
    if (this.nombreParticipants() >= reglages.maxParticipants) return echec('complet')
    this.sql.exec(
      'INSERT INTO participants (id, jeton, prenom, idee, cle_publique, cree_le) VALUES (?, ?, ?, ?, ?, ?)',
      p.id,
      p.empreinte,
      p.prenom,
      p.idee,
      p.clePublique,
      Date.now(),
    )
    return { ok: true }
  }

  /**
   * Sans jeton : le groupe accepte-t-il encore des inscrits ? Quelqu'un qui ouvre une
   * invitation en retard l'apprend avant de remplir le formulaire. Rien d'autre n'est dit.
   */
  ouverture(): Resultat<{ tire: boolean; complet: boolean }> {
    const g = this.groupe()
    if (!g) return echec('introuvable')
    const reglages = JSON.parse(g.reglages) as Reglages
    return {
      ok: true,
      tire: g.tire === 1,
      complet: this.nombreParticipants() >= reglages.maxParticipants,
    }
  }

  /**
   * Lecture réservée aux porteurs d'un jeton du groupe (organisateur ou participant).
   * `moi` dit qui lit ; pour un participant, `derniers` donne le dernier numéro de
   * chacun de ses deux fils, de quoi savoir si un message attend sans les interroger.
   */
  etat(empreinte: string): Resultat<{ etat: object }> {
    const g = this.groupe()
    if (!g) return echec('introuvable')
    const organisateur = g.jeton_organisateur === empreinte
    const moi = organisateur ? null : this.participant(empreinte)
    if (!organisateur && !moi) return echec('jeton')
    const participants = this.sql
      .exec<LigneParticipant>('SELECT * FROM participants ORDER BY cree_le, rowid')
      .toArray()
      .map((l) => ({ id: l.id, prenom: l.prenom, idee: l.idee, clePublique: l.cle_publique }))
    return {
      ok: true,
      etat: {
        evenement: g.evenement,
        dateEvenement: g.date_evenement,
        reglages: JSON.parse(g.reglages) as Reglages,
        tire: g.tire === 1,
        inscrits: participants.length,
        participants,
        moi: {
          id: moi?.id ?? null,
          organisateur,
          derniers: moi
            ? { donne: this.dernierNumero(moi.cible), recu: this.dernierNumero(moi.id) }
            : null,
        },
      },
    }
  }

  modifierIdee(empreinte: string, idee: string | null): Resultat {
    const g = this.groupe()
    if (!g) return echec('introuvable')
    const moi = this.participant(empreinte)
    if (!moi) return echec('jeton')
    if (this.termine(g)) return echec('termine')
    this.sql.exec('UPDATE participants SET idee = ? WHERE id = ?', idee, moi.id)
    return { ok: true }
  }

  /** Remplace l'ensemble des exclusions ; elles ne jouent qu'au prochain tirage. */
  definirExclusions(
    empreinte: string,
    exclusions: readonly { de: string; pour: string }[],
  ): Resultat {
    const g = this.groupe()
    if (!g) return echec('introuvable')
    if (g.jeton_organisateur !== empreinte) return echec('jeton')
    if (this.termine(g)) return echec('termine')
    const connus = new Set(
      this.sql
        .exec<{ id: string }>('SELECT id FROM participants')
        .toArray()
        .map((l) => l.id),
    )
    if (exclusions.length > connus.size * (connus.size - 1)) return echec('trop-d-exclusions')
    if (exclusions.some((e) => !connus.has(e.de) || !connus.has(e.pour))) {
      return echec('exclusion-inconnue')
    }
    this.ctx.storage.transactionSync(() => {
      this.sql.exec('DELETE FROM exclusions')
      for (const e of exclusions) {
        this.sql.exec('INSERT OR IGNORE INTO exclusions (de, pour) VALUES (?, ?)', e.de, e.pour)
      }
    })
    return { ok: true }
  }

  /**
   * Tire sur les ids opaques avec le moteur du domaine. `refaire` est la seule
   * façon de tirer une seconde fois : l'organisateur le demande explicitement,
   * et les fils de messages de l'ancien tirage disparaissent. Le résultat
   * n'est jamais renvoyé : seul chaque participant lira sa cible.
   */
  tirer(empreinte: string, refaire: boolean): Resultat {
    const g = this.groupe()
    if (!g) return echec('introuvable')
    if (g.jeton_organisateur !== empreinte) return echec('jeton')
    if (this.termine(g)) return echec('termine')
    if (refaire ? !g.tire : g.tire) return echec(refaire ? 'pas-tire' : 'deja-tire')

    const ids = this.sql
      .exec<{ id: string }>('SELECT id FROM participants ORDER BY cree_le, rowid')
      .toArray()
      .map((l) => l.id)
    const exclusions = this.sql
      .exec<{ de: string; pour: string }>('SELECT de, pour FROM exclusions')
      .toArray()
    const resultat = tirer(ids, exclusions, hasardCrypto)
    if (!resultat.ok) return echec('tirage-impossible', resultat.echec.type)

    this.ctx.storage.transactionSync(() => {
      this.sql.exec('DELETE FROM messages')
      this.sql.exec('DELETE FROM fils')
      for (const { de, pour } of resultat.paires) {
        this.sql.exec('UPDATE participants SET cible = ? WHERE id = ?', pour, de)
      }
      this.sql.exec('UPDATE groupe SET tire = 1')
    })
    return { ok: true }
  }

  /** Les exclusions posées, pour l'organisateur seul. */
  lireExclusions(empreinte: string): Resultat<{ exclusions: { de: string; pour: string }[] }> {
    const g = this.groupe()
    if (!g) return echec('introuvable')
    if (g.jeton_organisateur !== empreinte) return echec('jeton')
    return {
      ok: true,
      exclusions: this.sql
        .exec<{ de: string; pour: string }>('SELECT de, pour FROM exclusions ORDER BY de, pour')
        .toArray(),
    }
  }

  /**
   * Retire un inscrit, avant le tirage seulement : après, les paires existent et
   * le retirer les casserait. Ses exclusions partent avec lui. Pour l'organisateur
   * (id donné) ou pour le participant lui-même (`id` absent, jeton du participant).
   */
  retirer(empreinte: string, id: string | null): Resultat {
    const g = this.groupe()
    if (!g) return echec('introuvable')
    let retire: string
    if (id === null) {
      const moi = this.participant(empreinte)
      if (!moi) return echec('jeton')
      retire = moi.id
    } else {
      if (g.jeton_organisateur !== empreinte) return echec('jeton')
      retire = id
    }
    if (g.tire) return echec('deja-tire')
    const existe = this.sql.exec('SELECT 1 FROM participants WHERE id = ?', retire).toArray().length
    if (existe === 0) return echec('introuvable')
    this.ctx.storage.transactionSync(() => {
      this.sql.exec('DELETE FROM exclusions WHERE de = ? OR pour = ?', retire, retire)
      this.sql.exec('DELETE FROM participants WHERE id = ?', retire)
    })
    return { ok: true }
  }

  maCible(empreinte: string): Resultat<{ cible: string }> {
    const g = this.groupe()
    if (!g) return echec('introuvable')
    const moi = this.participant(empreinte)
    if (!moi) return echec('jeton')
    if (!g.tire || moi.cible === null) return echec('pas-tire')
    return { ok: true, cible: moi.cible }
  }

  /**
   * Un fil par cible, rangé sous l'id de la cible. « donne » : je suis le Santa,
   * le fil est celui de ma cible. « recu » : je suis la cible, le fil est le mien.
   * Le fil « recu » ne contient jamais l'id du Santa.
   */
  private ouvrirFil(empreinte: string, fil: Fil): Resultat<{ cible: string }> {
    const g = this.groupe()
    if (!g) return echec('introuvable')
    const moi = this.participant(empreinte)
    if (!moi) return echec('jeton')
    if (!(JSON.parse(g.reglages) as Reglages).messagerie) return echec('messagerie-desactivee')
    if (!g.tire) return echec('pas-tire')
    const cible = fil === 'donne' ? moi.cible : moi.id
    if (cible === null) return echec('pas-tire')
    return { ok: true, cible }
  }

  ecrireMessage(
    empreinte: string,
    p: { fil: Fil; cleSanta: string | null; contenu: string },
  ): Resultat<{ n: number }> {
    const ouvert = this.ouvrirFil(empreinte, p.fil)
    if (!ouvert.ok) return ouvert
    const { cible } = ouvert
    const fil = this.sql
      .exec<{ cle_santa: string }>('SELECT cle_santa FROM fils WHERE cible = ?', cible)
      .toArray()[0]
    const total = this.sql
      .exec<{ n: number }>('SELECT COUNT(*) AS n FROM messages WHERE cible = ?', cible)
      .one().n
    if (total >= BORNES.messagesParFil) return echec('fil-plein')

    if (p.fil === 'recu') {
      if (!fil) return echec('fil-vide')
    } else if (fil) {
      if (p.cleSanta !== null && p.cleSanta !== fil.cle_santa) return echec('cle-differente')
    } else if (p.cleSanta === null) {
      return echec('cle-manquante')
    }

    let n = 0
    this.ctx.storage.transactionSync(() => {
      if (p.fil === 'donne' && !fil && p.cleSanta !== null) {
        this.sql.exec('INSERT INTO fils (cible, cle_santa) VALUES (?, ?)', cible, p.cleSanta)
      }
      n = this.sql
        .exec<{ n: number }>(
          `INSERT INTO messages (cible, n, sens, contenu, cree_le)
           VALUES (?, (SELECT COALESCE(MAX(n), 0) + 1 FROM messages WHERE cible = ?), ?, ?, ?)
           RETURNING n`,
          cible,
          cible,
          p.fil === 'donne' ? 'santa' : 'cible',
          p.contenu,
          Date.now(),
        )
        .one().n
    })
    return { ok: true, n }
  }

  lireMessages(
    empreinte: string,
    fil: Fil,
    apres: number,
  ): Resultat<{ cleSanta: string | null; messages: Message[] }> {
    const ouvert = this.ouvrirFil(empreinte, fil)
    if (!ouvert.ok) return ouvert
    const { cible } = ouvert
    const cleSanta =
      this.sql
        .exec<{ cle_santa: string }>('SELECT cle_santa FROM fils WHERE cible = ?', cible)
        .toArray()[0]?.cle_santa ?? null
    const messages = this.sql
      .exec<{ n: number; sens: 'santa' | 'cible'; contenu: string; cree_le: number }>(
        'SELECT n, sens, contenu, cree_le FROM messages WHERE cible = ? AND n > ? ORDER BY n LIMIT ?',
        cible,
        apres,
        BORNES.messagesParFil,
      )
      .toArray()
      .map((l) => ({ n: l.n, sens: l.sens, contenu: l.contenu, creeLe: l.cree_le }))
    return { ok: true, cleSanta, messages }
  }

  async effacer(empreinte: string): Promise<Resultat> {
    const g = this.groupe()
    if (!g) return echec('introuvable')
    if (g.jeton_organisateur !== empreinte) return echec('jeton')
    await this.ctx.storage.deleteAlarm()
    await this.ctx.storage.deleteAll()
    return { ok: true }
  }

  /** Effacement automatique : tout part, l'alarme comprise. */
  override async alarm(): Promise<void> {
    await this.ctx.storage.deleteAll()
  }
}
