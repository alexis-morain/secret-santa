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
  type Droit,
  type LangueBot,
  type Plateforme,
  type RaisonEchec,
  type ResultatPartie,
} from './types'

/**
 * Une partie de Secret Santa lancée par un bot, dans un salon Telegram ou Discord. Contrairement
 * au site, un bot est un serveur : il voit les identifiants et prénoms en clair et garde les
 * paires pour pouvoir les renvoyer. Le tout part avec la partie : 30 jours après le jour de
 * l'événement, ou 60 jours après la création sans date. Rien n'est écrit dans les journaux.
 */

const JOUR = 86_400_000
/** Comme le reste du site : 30 jours après la fin du jour de l'événement. */
const APRES_JOUR_EVENEMENT = 31 * JOUR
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
  fil: string | null
  avis_ref: string | null
}

type LigneInscrit = {
  id: string
  nom: string
  langue: LangueBot
  cible_nom: string | null
  envoye: number
  echec: RaisonEchec | null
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
      .exec<LigneInscrit>(
        'SELECT id, nom, langue, cible_nom, envoye, echec FROM inscrits ORDER BY ordre',
      )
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
    fil?: string | null
  }): Promise<ResultatPartie> {
    if (this.existe()) return refus('existe')
    const maintenant = Date.now()
    const fin =
      p.date === null
        ? maintenant + SANS_DATE
        : Math.max(
            Date.parse(`${p.date}T00:00:00Z`) + APRES_JOUR_EVENEMENT,
            maintenant + APRES_JOUR_EVENEMENT,
          )
    this.ctx.storage.transactionSync(() => {
      this.sql.exec(`CREATE TABLE partie (
        cle INTEGER PRIMARY KEY CHECK (cle = 1), plateforme TEXT NOT NULL, chat TEXT NOT NULL,
        id TEXT NOT NULL, organisateur_id TEXT NOT NULL, organisateur_nom TEXT NOT NULL,
        budget TEXT, date TEXT, langue TEXT NOT NULL, etat TEXT NOT NULL, message_ref TEXT,
        fil TEXT, avis_ref TEXT,
        cree_le INTEGER NOT NULL)`)
      this.sql.exec(`CREATE TABLE inscrits (
        id TEXT PRIMARY KEY, nom TEXT NOT NULL, langue TEXT NOT NULL, ordre INTEGER NOT NULL,
        cible_nom TEXT, envoye INTEGER NOT NULL DEFAULT 0, echec TEXT)`)
      this.sql.exec(
        `INSERT INTO partie (cle, plateforme, chat, id, organisateur_id, organisateur_nom, budget,
           date, langue, etat, fil, cree_le) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, 'ouverte', ?, ?)`,
        p.plateforme,
        p.chat,
        p.id,
        p.organisateur.id,
        p.organisateur.nom,
        p.budget,
        p.date,
        p.langue,
        p.fil ?? null,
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
      echec: i.echec,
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
      fil: l.fil,
      avisRef: l.avis_ref,
    }
  }

  async definirMessage(ref: string): Promise<void> {
    if (this.existe()) this.sql.exec('UPDATE partie SET message_ref = ?', ref)
  }

  /** Le message « qui doit ouvrir le bot » : un seul, édité à chaque nouvel essai. */
  async definirAvis(ref: string): Promise<void> {
    if (this.existe()) this.sql.exec('UPDATE partie SET avis_ref = ?', ref)
  }

  private permis(l: LignePartie, d: Droit): boolean {
    return d.admin || l.organisateur_id === d.par
  }

  /** Ouvre-t-elle encore aux changements ? Sinon, pourquoi pas. */
  private fermee(l: LignePartie): CodePartie | null {
    return l.etat === 'tiree' ? 'tiree' : l.etat === 'annulee' ? 'annulee' : null
  }

  /**
   * `noms` : les formes du nom par ordre de préférence (prénom, prénom et initiale, prénom et
   * @pseudo) ; la première libre est prise. Aucune : « Participant n ».
   */
  async rejoindre(p: { id: string; noms: string[]; langue: LangueBot }): Promise<ResultatPartie> {
    const l = this.ligne()
    if (!l) return refus('introuvable')
    const f = this.fermee(l)
    if (f) return refus(f)
    const deja = this.inscrits()
    if (deja.some((i) => i.id === p.id)) return { ok: true }
    if (deja.length >= MAX_INSCRITS) return refus('complet')
    const pris = new Set(deja.map((i) => cleNom(i.nom)))
    const propres = p.noms.map((n) => nettoyerNom(n).slice(0, 40)).filter((n) => n !== '')
    let nom = propres.find((n) => !pris.has(cleNom(n)))
    if (nom === undefined) {
      const base = propres[0] ?? 'Participant'
      for (let k = propres.length === 0 ? deja.length + 1 : 2; ; k++) {
        const essai = `${base} ${propres.length === 0 ? k : `(${k})`}`
        if (!pris.has(cleNom(essai))) {
          nom = essai
          break
        }
      }
    }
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

  async annuler(d: Droit): Promise<ResultatPartie> {
    const l = this.ligne()
    if (!l) return refus('introuvable')
    if (!this.permis(l, d)) return refus('interdit')
    const f = this.fermee(l)
    if (f) return refus(f)
    this.sql.exec("UPDATE partie SET etat = 'annulee'")
    // Rien à garder d'une partie annulée, sauf de quoi dire qu'elle l'est.
    this.sql.exec('DELETE FROM inscrits')
    return { ok: true }
  }

  /** Tire au sort avec le moteur du site (sans exclusions) ; garde les paires pour renvoyer. */
  async tirer(d: Droit): Promise<ResultatPartie<{ envois: EnvoiPrive[] }>> {
    const l = this.ligne()
    if (!l) return refus('introuvable')
    if (!this.permis(l, d)) return refus('interdit')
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
    if (this.existe())
      this.sql.exec('UPDATE inscrits SET envoye = 1, echec = NULL WHERE id = ?', id)
  }

  /** Le message privé n'est pas parti : garde pourquoi, pour le dire dans le message public. */
  async marquerEchec(id: string, raison: RaisonEchec): Promise<void> {
    if (this.existe())
      this.sql.exec('UPDATE inscrits SET envoye = 0, echec = ? WHERE id = ?', raison, id)
  }

  /** Les messages privés pas encore partis, pour l'organisateur qui demande de les renvoyer. */
  async aRenvoyer(d: Droit): Promise<ResultatPartie<{ envois: EnvoiPrive[] }>> {
    const l = this.ligne()
    if (!l) return refus('introuvable')
    if (!this.permis(l, d)) return refus('interdit')
    if (l.etat !== 'tiree') return refus('pas-tiree')
    return { ok: true, envois: this.envoisA(this.inscrits().filter((i) => i.envoye === 0)) }
  }

  override async alarm(): Promise<void> {
    await this.ctx.storage.deleteAll()
  }
}
