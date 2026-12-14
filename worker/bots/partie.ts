import { DurableObject } from 'cloudflare:workers'
import { hasardCrypto } from '../../src/domain/hasard'
import { cleNom, nettoyerNom } from '../../src/domain/noms'
import { tirer } from '../../src/domain/tirage'
import {
  MAX_INSCRITS,
  MIN_INSCRITS,
  type CodePartie,
  type EnvoiPrive,
  type EtatPartie,
  type InscritBot,
  type LangueBot,
  type Plateforme,
  type ResultatPartie,
} from './types'

/**
 * Une partie de Secret Santa lancée par un bot, dans un salon Telegram ou Discord. Contrairement
 * au site, un bot est un serveur : il voit les identifiants et prénoms en clair et garde les
 * paires pour pouvoir les renvoyer. Le tout part avec la partie : 30 jours après la date, ou
 * 60 jours après la création sans date. Rien n'est écrit dans les journaux.
 */

const JOUR = 86_400_000
const APRES_DATE = 31 * JOUR
const SANS_DATE = 60 * JOUR

const refus = (code: CodePartie): { ok: false; code: CodePartie } => ({ ok: false, code })

type LignePartie = {
  plateforme: Plateforme
  chat: string
  id: string
  organisateur_id: string
  organisateur_nom: string
  budget: string | null
  date: string | null
  langue: LangueBot
  etat: 'ouverte' | 'tiree' | 'annulee'
  message_ref: string | null
}

type LigneInscrit = {
  id: string
  nom: string
  langue: LangueBot
  cible_nom: string | null
  envoye: number
}

export class Partie extends DurableObject<Env> {
  private sql = this.ctx.storage.sql

  // Le schéma n'est créé qu'à la création : sonder un id inconnu n'écrit rien.
  private existe(): boolean {
    return (
      this.sql
        .exec("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'partie'")
        .toArray().length > 0
    )
  }

  private ligne(): LignePartie | null {
    if (!this.existe()) return null
    return this.sql.exec<LignePartie>('SELECT * FROM partie').toArray()[0] ?? null
  }

  private inscrits(): LigneInscrit[] {
    return this.sql
      .exec<LigneInscrit>('SELECT id, nom, langue, cible_nom, envoye FROM inscrits ORDER BY ordre')
      .toArray()
  }

  async creer(p: {
    plateforme: Plateforme
    chat: string
    id: string
    organisateur: { id: string; nom: string }
    budget: string | null
    date: string | null
    langue: LangueBot
  }): Promise<ResultatPartie> {
    if (this.existe()) return refus('existe')
    const maintenant = Date.now()
    const fin =
      p.date === null
        ? maintenant + SANS_DATE
        : Math.max(Date.parse(`${p.date}T00:00:00Z`) + APRES_DATE, maintenant + APRES_DATE)
    this.ctx.storage.transactionSync(() => {
      this.sql.exec(`CREATE TABLE partie (
        cle INTEGER PRIMARY KEY CHECK (cle = 1), plateforme TEXT NOT NULL, chat TEXT NOT NULL,
        id TEXT NOT NULL, organisateur_id TEXT NOT NULL, organisateur_nom TEXT NOT NULL,
        budget TEXT, date TEXT, langue TEXT NOT NULL, etat TEXT NOT NULL, message_ref TEXT,
        cree_le INTEGER NOT NULL)`)
      this.sql.exec(`CREATE TABLE inscrits (
        id TEXT PRIMARY KEY, nom TEXT NOT NULL, langue TEXT NOT NULL, ordre INTEGER NOT NULL,
        cible_nom TEXT, envoye INTEGER NOT NULL DEFAULT 0)`)
      this.sql.exec(
        `INSERT INTO partie (cle, plateforme, chat, id, organisateur_id, organisateur_nom, budget,
           date, langue, etat, cree_le) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, 'ouverte', ?)`,
        p.plateforme,
        p.chat,
        p.id,
        p.organisateur.id,
        p.organisateur.nom,
        p.budget,
        p.date,
        p.langue,
        maintenant,
      )
    })
    await this.ctx.storage.setAlarm(fin)
    return { ok: true }
  }

  async etat(): Promise<EtatPartie | null> {
    const l = this.ligne()
    if (!l) return null
    const inscrits: InscritBot[] = this.inscrits().map((i) => ({
      id: i.id,
      nom: i.nom,
      langue: i.langue,
      envoye: i.envoye === 1,
    }))
    return {
      id: l.id,
      plateforme: l.plateforme,
      chat: l.chat,
      organisateur: { id: l.organisateur_id, nom: l.organisateur_nom },
      budget: l.budget,
      date: l.date,
      langue: l.langue,
      etat: l.etat,
      inscrits,
      messageRef: l.message_ref,
    }
  }

  async definirMessage(ref: string): Promise<void> {
    if (this.existe()) this.sql.exec('UPDATE partie SET message_ref = ?', ref)
  }

  /** Ouvre-t-elle encore aux changements ? Sinon, pourquoi pas. */
  private fermee(l: LignePartie): CodePartie | null {
    return l.etat === 'tiree' ? 'tiree' : l.etat === 'annulee' ? 'annulee' : null
  }

  async rejoindre(p: { id: string; nom: string; langue: LangueBot }): Promise<ResultatPartie> {
    const l = this.ligne()
    if (!l) return refus('introuvable')
    const f = this.fermee(l)
    if (f) return refus(f)
    const deja = this.inscrits()
    if (deja.some((i) => i.id === p.id)) return { ok: true }
    if (deja.length >= MAX_INSCRITS) return refus('complet')
    // Deux personnes de même prénom restent deux personnes : « Alex », « Alex (2) ».
    const base = nettoyerNom(p.nom).slice(0, 40) || '?'
    const pris = new Set(deja.map((i) => cleNom(i.nom)))
    let nom = base
    for (let k = 2; pris.has(cleNom(nom)); k++) nom = `${base} (${k})`
    this.sql.exec(
      'INSERT INTO inscrits (id, nom, langue, ordre) VALUES (?, ?, ?, (SELECT COALESCE(MAX(ordre), 0) + 1 FROM inscrits))',
      p.id,
      nom,
      p.langue,
    )
    return { ok: true }
  }

  async quitter(id: string): Promise<ResultatPartie> {
    const l = this.ligne()
    if (!l) return refus('introuvable')
    const f = this.fermee(l)
    if (f) return refus(f)
    this.sql.exec('DELETE FROM inscrits WHERE id = ?', id)
    return { ok: true }
  }

  async annuler(par: string): Promise<ResultatPartie> {
    const l = this.ligne()
    if (!l) return refus('introuvable')
    if (l.organisateur_id !== par) return refus('interdit')
    const f = this.fermee(l)
    if (f) return refus(f)
    this.sql.exec("UPDATE partie SET etat = 'annulee'")
    // Rien à garder d'une partie annulée, sauf de quoi dire qu'elle l'est.
    this.sql.exec('DELETE FROM inscrits')
    return { ok: true }
  }

  /** Tire au sort avec le moteur du site (sans exclusions) ; garde les paires pour renvoyer. */
  async tirer(par: string): Promise<ResultatPartie<{ envois: EnvoiPrive[] }>> {
    const l = this.ligne()
    if (!l) return refus('introuvable')
    if (l.organisateur_id !== par) return refus('interdit')
    const f = this.fermee(l)
    if (f) return refus(f)
    const inscrits = this.inscrits()
    if (inscrits.length < MIN_INSCRITS) return refus('trop-peu')
    const r = tirer(
      inscrits.map((i) => i.nom),
      [],
      hasardCrypto,
    )
    if (!r.ok) return refus('tirage-impossible')
    this.ctx.storage.transactionSync(() => {
      for (const p of r.paires) {
        this.sql.exec('UPDATE inscrits SET cible_nom = ? WHERE nom = ?', p.pour, p.de)
      }
      this.sql.exec("UPDATE partie SET etat = 'tiree'")
    })
    return { ok: true, envois: this.envoisA(this.inscrits()) }
  }

  private envoisA(lignes: LigneInscrit[]): EnvoiPrive[] {
    return lignes.flatMap((i) =>
      i.cible_nom === null ? [] : [{ id: i.id, nom: i.nom, langue: i.langue, cible: i.cible_nom }],
    )
  }

  async marquerEnvoye(id: string): Promise<void> {
    if (this.existe()) this.sql.exec('UPDATE inscrits SET envoye = 1 WHERE id = ?', id)
  }

  /** Les messages privés pas encore partis, pour l'organisateur qui demande de les renvoyer. */
  async aRenvoyer(par: string): Promise<ResultatPartie<{ envois: EnvoiPrive[] }>> {
    const l = this.ligne()
    if (!l) return refus('introuvable')
    if (l.organisateur_id !== par) return refus('interdit')
    if (l.etat !== 'tiree') return refus('pas-tiree')
    return { ok: true, envois: this.envoisA(this.inscrits().filter((i) => i.envoye === 0)) }
  }

  override async alarm(): Promise<void> {
    await this.ctx.storage.deleteAll()
  }
}
