import { DurableObject } from 'cloudflare:workers'
import { hasardCrypto } from '../src/domain/hasard'
import { empreinteJeton } from '../src/crypto/groupe'
import { tirer } from '../src/domain/tirage'
import { rappelsPossibles } from '../src/domain/rappels'
import { DELAI_CONFIRMATION, MoteurRappels, type LangueMail } from './rappels'
import { egalEnTempsConstant } from './comparer'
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
  | 'mail-deja-utilise'
  | 'sans-rappel'
  | 'envoi-impossible'
  | 'expire'
  | 'deja-confirme'

export type Echec = { ok: false; code: CodeEchec; raison?: string }

export type Resultat<T = object> = ({ ok: true } & T) | Echec

const echec = (code: CodeEchec, raison?: string): Echec =>
  raison === undefined ? { ok: false, code } : { ok: false, code, raison }

/** Ce qu'il faut pour inscrire quelqu'un (avant ou après le tirage). */
export interface Inscription {
  id: string
  empreinte: string
  prenom: string
  idee: string | null
  clePublique: string
  mail: string | null
  langue: LangueMail
  /** Le prénom de l'inscrit, en clair, pour le seul mail de confirmation : jamais gardé. */
  prenomMail?: string
}

/** Qui cède sa cible à la prochaine personne inscrite après le tirage. */
export type Cede = 'moi' | 'hasard'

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
  id_groupe: string | null
  /** Id de celui qui cédera sa cible à la prochaine personne inscrite après le tirage. */
  place_tardive: string | null
}

type LigneParticipant = {
  id: string
  jeton: string
  prenom: string
  idee: string | null
  cle_publique: string
  cible: string | null
  /** Quand sa cible a changé parce que quelqu'un a pris une place ouverte après le tirage. */
  cible_changee_le: number | null
  mail: string | null
  mail_cle: string | null
  mail_confirme: number
  mail_demande_le: number | null
  langue: string | null
  /**
   * Secret du lien de désinscription, gardé en clair : le Worker reconstruit le lien (page `#r.` et
   * en-tête List-Unsubscribe) à chaque rappel, des jours après l'inscription, donc il doit le relire.
   * Il ne sert qu'à retirer cette adresse, il part avec elle (après le rappel de la veille, à la
   * désinscription, au retrait) et ne donne accès à rien d'autre. Une empreinte ne permettrait pas
   * d'écrire le lien ; le dériver par HMAC d'un secret du Worker serait possible, mais ajouterait un
   * second secret à tenir pour un gain nul : qui lit la base lit déjà l'adresse.
   */
  jeton_rappel: string | null
  /** Ancienne colonne : le secret en clair, vidée par `migrerSecrets`. N'est plus jamais écrite. */
  jeton_confirmation: string | null
  /** SHA-256 du secret du mail de confirmation : le clair ne vit que dans le mail. */
  empreinte_confirmation: string | null
}

/**
 * Les empreintes de jetons se comparent avec `!==`, donc pas à temps constant. Sans
 * risque : ce sont des SHA-256 de jetons de 256 bits, et un attaquant qui mesurerait
 * la durée n'apprend que des octets de l'empreinte, dont on ne remonte pas au jeton.
 */
export class Groupe extends DurableObject<Env> {
  private sql = this.ctx.storage.sql
  private rappels = new MoteurRappels(this.ctx, this.env)

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    // Un groupe créé avant l'empreinte garde son secret de confirmation en clair : converti au réveil.
    ctx.blockConcurrencyWhile(() => this.migrerSecrets())
  }

  /**
   * Migration : tout `jeton_confirmation` encore en clair devient son empreinte SHA-256, puis la
   * colonne en clair est vidée. Sans effet sur un groupe inconnu ou déjà migré.
   */
  async migrerSecrets(): Promise<void> {
    if (!this.existe()) return
    this.assurerSchema()
    const anciens = this.sql
      .exec<{ id: string; jeton_confirmation: string }>(
        'SELECT id, jeton_confirmation FROM participants WHERE jeton_confirmation IS NOT NULL',
      )
      .toArray()
    for (const a of anciens) {
      this.sql.exec(
        'UPDATE participants SET empreinte_confirmation = ?, jeton_confirmation = NULL WHERE id = ?',
        await empreinteJeton(a.jeton_confirmation),
        a.id,
      )
    }
  }

  // Le schéma n'est créé qu'à la création du groupe : sonder un id inconnu n'écrit rien.
  private existe(): boolean {
    return (
      this.sql
        .exec("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'groupe'")
        .toArray().length > 0
    )
  }

  private schemaAJour = false

  /** Un groupe créé avant les rappels reçoit les colonnes et tables qui lui manquent. */
  private assurerSchema(): void {
    if (this.schemaAJour) return
    const colonnes = (table: string) =>
      this.sql
        .exec<{ name: string }>(`SELECT name FROM pragma_table_info('${table}')`)
        .toArray()
        .map((c) => c.name)
    const aAjouter = [
      ['mail', 'TEXT'],
      ['mail_cle', 'TEXT'],
      ['mail_confirme', 'INTEGER NOT NULL DEFAULT 0'],
      ['mail_demande_le', 'INTEGER'],
      ['langue', 'TEXT'],
      ['jeton_rappel', 'TEXT'],
      ['jeton_confirmation', 'TEXT'],
      ['empreinte_confirmation', 'TEXT'],
      ['cible_changee_le', 'INTEGER'],
    ] as const
    for (const [c, type] of aAjouter) {
      if (!colonnes('participants').includes(c))
        this.sql.exec(`ALTER TABLE participants ADD COLUMN ${c} ${type}`)
    }
    if (!colonnes('groupe').includes('id_groupe'))
      this.sql.exec('ALTER TABLE groupe ADD COLUMN id_groupe TEXT')
    if (!colonnes('groupe').includes('place_tardive'))
      this.sql.exec('ALTER TABLE groupe ADD COLUMN place_tardive TEXT')
    this.sql.exec('CREATE UNIQUE INDEX IF NOT EXISTS mail_unique ON participants (mail_cle)')
    this.creerPlancher()
    this.rappels.creerTables()
    this.schemaAJour = true
  }

  /**
   * Quand le fil rangé sous une cible est supprimé (un nouveau Santa arrive), on garde son dernier
   * numéro : le fil suivant repart au-delà, et le compteur « lu » du navigateur de la cible ne peut
   * pas masquer ses nouveaux messages.
   */
  private creerPlancher(): void {
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS plancher_fils (
        cible TEXT PRIMARY KEY,
        dernier INTEGER NOT NULL
      )`)
  }

  private groupe(): LigneGroupe | null {
    if (!this.existe()) return null
    this.assurerSchema()
    return this.sql.exec<LigneGroupe>('SELECT * FROM groupe').toArray()[0] ?? null
  }

  private participant(empreinte: string): LigneParticipant | null {
    return (
      this.sql
        .exec<LigneParticipant>('SELECT * FROM participants WHERE jeton = ?', empreinte)
        .toArray()[0] ?? null
    )
  }

  /** Quand le groupe est effacé : 30 jours après l'événement, ou 90 jours après la création sans date. */
  private echeanceEffacement(dateEvenement: string | null, creeLe: number): number {
    return dateEvenement === null
      ? creeLe + EFFACEMENT_SANS_DATE
      : Date.parse(`${dateEvenement}T00:00:00Z`) + EFFACEMENT_APRES_EVENEMENT
  }

  /** Quand ce groupe est effacé, selon sa date d'événement actuelle. */
  private effacementDe(g: LigneGroupe): number {
    return this.echeanceEffacement(g.date_evenement, g.cree_le)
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

  /** Le dernier numéro d'un fil supprimé, 0 si aucun ne l'a été. */
  private plancher(cible: string): number {
    return (
      this.sql
        .exec<{ dernier: number }>('SELECT dernier FROM plancher_fils WHERE cible = ?', cible)
        .toArray()[0]?.dernier ?? 0
    )
  }

  private nombreParticipants(): number {
    return this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM participants').one().n
  }

  async creer(p: {
    /** Id du groupe (nom de l'objet) : sert aux adresses de désinscription des rappels. */
    id: string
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
          tire INTEGER NOT NULL DEFAULT 0,
          id_groupe TEXT,
          place_tardive TEXT
        )`)
      this.sql.exec(`
        CREATE TABLE participants (
          id TEXT PRIMARY KEY,
          jeton TEXT NOT NULL UNIQUE,
          prenom TEXT NOT NULL,
          idee TEXT,
          cle_publique TEXT NOT NULL,
          cible TEXT,
          cible_changee_le INTEGER,
          cree_le INTEGER NOT NULL,
          mail TEXT,
          mail_cle TEXT,
          mail_confirme INTEGER NOT NULL DEFAULT 0,
          mail_demande_le INTEGER,
          langue TEXT,
          jeton_rappel TEXT,
          jeton_confirmation TEXT,
          empreinte_confirmation TEXT
        )`)
      this.sql.exec('CREATE UNIQUE INDEX mail_unique ON participants (mail_cle)')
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
      this.creerPlancher()
      this.rappels.creerTables()
      this.rappels.programmer(p.dateEvenement, maintenant)
      this.sql.exec(
        'INSERT INTO groupe (cle, evenement, date_evenement, reglages, jeton_organisateur, cree_le, id_groupe) VALUES (1, ?, ?, ?, ?, ?, ?)',
        p.evenement,
        p.dateEvenement,
        JSON.stringify(p.reglages),
        p.empreinteOrganisateur,
        maintenant,
        p.id,
      )
    })
    // Jamais de groupe sans date d'effacement : si l'alarme ne se pose pas, rien n'est gardé.
    try {
      // La première alarme : un rappel à venir, sinon l'effacement.
      await this.rappels.reprogrammerAlarme(this.echeanceEffacement(p.dateEvenement, maintenant))
    } catch {
      await this.ctx.storage.deleteAll()
      return echec('alarme')
    }
    return { ok: true }
  }

  /**
   * L'adresse des rappels est-elle acceptable pour ce groupe ? Il faut qu'il reste un rappel à
   * envoyer (une date d'événement assez lointaine) et que personne d'autre dans le groupe n'ait
   * déjà cette adresse. `exclure` : l'inscrit qui la redonne lui-même.
   */
  private verifierMail(g: LigneGroupe, mail: string, exclure: string | null): Resultat {
    if (rappelsPossibles(g.date_evenement, Date.now()).aucun) return echec('sans-rappel')
    const pris = this.sql
      .exec<{ id: string }>(
        'SELECT id FROM participants WHERE mail_cle = ?',
        mail.trim().toLowerCase(),
      )
      .toArray()[0]
    if (pris && pris.id !== exclure) return echec('mail-deja-utilise')
    return { ok: true }
  }

  /** Avant d'envoyer un mail de confirmation (et de compter ce mail dans le plafond global). */
  pretPourMail(mail: string, empreinte: string | null): Resultat {
    const g = this.groupe()
    if (!g) return echec('introuvable')
    const moi = empreinte === null ? null : this.participant(empreinte)
    return this.verifierMail(g, mail, moi?.id ?? null)
  }

  /**
   * Envoie le mail de confirmation d'une adresse qui vient d'être donnée. `false` : le mail n'est
   * pas parti, l'appelant annule l'inscription.
   */
  private async confirmerParMail(
    g: LigneGroupe,
    p: Inscription,
    jetonConfirmation: string,
  ): Promise<boolean> {
    if (p.mail === null) return true
    try {
      await this.rappels.envoyerConfirmation({
        groupe: g.id_groupe ?? '',
        participant: p.id,
        mail: p.mail,
        langue: p.langue,
        jetonConfirmation,
        ...(p.prenomMail !== undefined && { prenom: p.prenomMail }),
      })
      return true
    } catch {
      return false
    }
  }

  async rejoindre(p: Inscription): Promise<Resultat> {
    const g = this.groupe()
    if (!g) return echec('introuvable')
    if (g.tire) return this.rejoindreApresTirage(g, p)
    const reglages = JSON.parse(g.reglages) as Reglages
    if (this.nombreParticipants() >= reglages.maxParticipants) return echec('complet')
    if (p.mail !== null) {
      const v = this.verifierMail(g, p.mail, null)
      if (!v.ok) return v
    }
    const maintenant = Date.now()
    const confirmation = p.mail === null ? null : this.rappels.nouveauJeton()
    this.insererInscrit(
      p,
      maintenant,
      confirmation === null ? null : await empreinteJeton(confirmation),
      null,
    )
    if (confirmation !== null) {
      if (!(await this.confirmerParMail(g, p, confirmation))) {
        // Aucune inscription à moitié faite : sans mail de confirmation, ni inscrit ni adresse.
        this.sql.exec('DELETE FROM participants WHERE id = ?', p.id)
        return echec('envoi-impossible')
      }
      await this.rappels.reprogrammerAlarme(this.effacementDe(g))
    }
    return { ok: true }
  }

  private insererInscrit(
    p: Inscription,
    maintenant: number,
    empreinteConfirmation: string | null,
    cible: string | null,
  ): void {
    this.sql.exec(
      `INSERT INTO participants (id, jeton, prenom, idee, cle_publique, cible, cree_le,
         mail, mail_cle, mail_confirme, mail_demande_le, langue, jeton_rappel, empreinte_confirmation)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`,
      p.id,
      p.empreinte,
      p.prenom,
      p.idee,
      p.clePublique,
      cible,
      maintenant,
      p.mail,
      p.mail?.trim().toLowerCase() ?? null,
      p.mail === null ? null : maintenant,
      p.mail === null ? null : p.langue,
      p.mail === null ? null : this.rappels.nouveauJeton(),
      empreinteConfirmation,
    )
  }

  /** La place ouverte, si elle l'est encore : tirage fait, événement pas fini, une place à prendre. */
  private placeOuverte(g: LigneGroupe): string | null {
    return g.tire === 1 && !this.termine(g) ? g.place_tardive : null
  }

  /**
   * Inscription sur une place ouverte après le tirage : le nouveau reçoit la cible de A, A reçoit
   * le nouveau. A est l'organisateur (« moi », id gardé à l'ouverture) ou, pour « hasard », un
   * inscrit tiré ici, dans la même séquence synchrone que la transaction, et qui n'est révélé à
   * personne. Rien d'asynchrone entre les derniers contrôles et la transaction, donc une seule
   * personne prend la place. Le fil de l'ancienne cible disparaît : son nouveau Santa ne peut pas
   * le lire. Le mail de confirmation du nouveau part d'abord, et s'il échoue rien n'a changé ; si la
   * place est prise pendant l'envoi, ce mail est parti pour rien (son lien ne mène à aucun inscrit).
   * Celui qui prévient A part après, et son échec ne défait rien.
   */
  private async rejoindreApresTirage(g: LigneGroupe, p: Inscription): Promise<Resultat> {
    if (this.placeOuverte(g) === null) return echec('deja-tire')
    const verifier = (): Resultat<{ a: LigneParticipant & { cible: string } }> => {
      const courant = this.groupe()
      const place = courant ? this.placeOuverte(courant) : null
      if (place === null) return echec('deja-tire')
      const reglages = JSON.parse(g.reglages) as Reglages
      if (this.nombreParticipants() >= reglages.maxParticipants) return echec('complet')
      if (p.mail !== null) {
        const v = this.verifierMail(g, p.mail, null)
        if (!v.ok) return v
      }
      let idA = place
      if (place === 'hasard') {
        const ids = this.sql
          .exec<{ id: string }>('SELECT id FROM participants ORDER BY cree_le, rowid')
          .toArray()
        idA = ids[hasardCrypto(ids.length)]?.id ?? ''
      }
      const a = this.sql
        .exec<LigneParticipant>('SELECT * FROM participants WHERE id = ?', idA)
        .toArray()[0]
      if (!a || a.cible === null) return echec('deja-tire')
      return { ok: true, a: { ...a, cible: a.cible } }
    }
    const premier = verifier()
    if (!premier.ok) return premier

    const confirmation = p.mail === null ? null : this.rappels.nouveauJeton()
    const empreinteConfirmation = confirmation === null ? null : await empreinteJeton(confirmation)
    if (confirmation !== null && !(await this.confirmerParMail(g, p, confirmation))) {
      return echec('envoi-impossible')
    }

    // Pendant l'envoi, un autre a pu prendre la place : on relit tout, sans attendre rien d'autre.
    const r = verifier()
    if (!r.ok) return r
    const { a } = r
    const maintenant = Date.now()
    this.ctx.storage.transactionSync(() => {
      this.insererInscrit(p, maintenant, empreinteConfirmation, a.cible)
      this.sql.exec(
        'UPDATE participants SET cible = ?, cible_changee_le = ? WHERE id = ?',
        p.id,
        maintenant,
        a.id,
      )
      // Le fil de l'ancienne cible disparaît, mais sa numérotation continue.
      const dernier = this.dernierNumero(a.cible)
      this.sql.exec(
        'INSERT OR REPLACE INTO plancher_fils (cible, dernier) VALUES (?, ?)',
        a.cible,
        Math.max(dernier, this.plancher(a.cible)),
      )
      this.sql.exec('DELETE FROM messages WHERE cible = ?', a.cible)
      this.sql.exec('DELETE FROM fils WHERE cible = ?', a.cible)
      this.sql.exec('UPDATE groupe SET place_tardive = NULL')
    })
    if (p.mail !== null) await this.rappels.reprogrammerAlarme(this.effacementDe(g))
    await this.rappels.prevenirCibleChangee(g, a)
    return { ok: true }
  }

  /**
   * L'organisateur ouvre une place après le tirage : la prochaine personne inscrite par le lien
   * d'invitation entre dans le tirage. `cede` dit qui lui cède sa cible, sans jamais le nommer :
   * « moi » (l'organisateur, qui le prouve avec le jeton de son propre participant) ou « hasard »
   * (le serveur tire à l'inscription). `null` referme la place. Rouvrir change simplement qui cède.
   */
  ouvrirPlaceTardive(
    empreinte: string,
    cede: Cede | null,
    empreinteParticipant: string | null,
  ): Resultat {
    const g = this.groupe()
    if (!g) return echec('introuvable')
    if (g.jeton_organisateur !== empreinte) return echec('jeton')
    if (!g.tire) return echec('pas-tire')
    if (this.termine(g)) return echec('termine')
    let valeur: string | null = null
    if (cede !== null) {
      const reglages = JSON.parse(g.reglages) as Reglages
      if (this.nombreParticipants() >= reglages.maxParticipants) return echec('complet')
      if (cede === 'hasard') {
        valeur = 'hasard'
      } else {
        const moi = empreinteParticipant === null ? null : this.participant(empreinteParticipant)
        if (!moi) return echec('jeton')
        valeur = moi.id
      }
    }
    this.sql.exec('UPDATE groupe SET place_tardive = ?', valeur)
    return { ok: true }
  }

  /**
   * Sans jeton : le groupe accepte-t-il encore des inscrits ? Quelqu'un qui ouvre une
   * invitation en retard l'apprend avant de remplir le formulaire. Rien d'autre n'est dit.
   */
  ouverture(): Resultat<{
    tire: boolean
    complet: boolean
    dateEvenement: string | null
    placeTardive: boolean
  }> {
    const g = this.groupe()
    if (!g) return echec('introuvable')
    const reglages = JSON.parse(g.reglages) as Reglages
    return {
      ok: true,
      tire: g.tire === 1,
      complet: this.nombreParticipants() >= reglages.maxParticipants,
      dateEvenement: g.date_evenement,
      placeTardive: this.placeOuverte(g) !== null,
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
        // Une place est ouverte après le tirage : seulement le fait, jamais qui cède.
        placeTardive: this.placeOuverte(g) !== null,
        participants,
        moi: {
          id: moi?.id ?? null,
          organisateur,
          changee: moi?.cible_changee_le != null,
          derniers: moi
            ? { donne: this.dernierNumero(moi.cible), recu: this.dernierNumero(moi.id) }
            : null,
          // L'adresse elle-même n'est jamais renvoyée : seulement le fait qu'il y en a une.
          rappel: moi?.mail != null && moi.mail_confirme === 1,
          rappelEnAttente: moi?.mail != null && moi.mail_confirme !== 1,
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
      this.sql.exec('DELETE FROM plancher_fils')
      for (const { de, pour } of resultat.paires) {
        this.sql.exec('UPDATE participants SET cible = ? WHERE id = ?', pour, de)
      }
      this.sql.exec('UPDATE participants SET cible_changee_le = NULL')
      this.sql.exec('UPDATE groupe SET tire = 1, place_tardive = NULL')
    })
    return { ok: true }
  }

  /**
   * Ajoute, remplace (`mail`) ou retire (`null`) l'adresse des rappels de son porteur. Une
   * adresse est d'abord « en attente » : un mail de confirmation part, et aucun rappel ne part
   * tant qu'elle n'est pas confirmée (au bout de 48 h, elle est effacée).
   */
  async definirMail(
    empreinte: string,
    p: { mail: string | null; langue: LangueMail; prenom?: string },
  ): Promise<Resultat> {
    const g = this.groupe()
    if (!g) return echec('introuvable')
    const moi = this.participant(empreinte)
    if (!moi) return echec('jeton')
    if (p.mail === null) {
      this.rappels.effacerAdresseDe(moi.id)
      await this.rappels.reprogrammerAlarme(this.effacementDe(g))
      return { ok: true }
    }
    const v = this.verifierMail(g, p.mail, moi.id)
    if (!v.ok) return v
    const confirmation = this.rappels.nouveauJeton()
    this.sql.exec(
      `UPDATE participants SET mail = ?, mail_cle = ?, mail_confirme = 0, mail_demande_le = ?,
         langue = ?, jeton_rappel = ?, empreinte_confirmation = ? WHERE id = ?`,
      p.mail,
      p.mail.trim().toLowerCase(),
      Date.now(),
      p.langue,
      this.rappels.nouveauJeton(),
      await empreinteJeton(confirmation),
      moi.id,
    )
    try {
      await this.rappels.envoyerConfirmation({
        groupe: g.id_groupe ?? '',
        participant: moi.id,
        mail: p.mail,
        langue: p.langue,
        jetonConfirmation: confirmation,
        ...(p.prenom !== undefined && { prenom: p.prenom }),
      })
    } catch {
      this.rappels.effacerAdresseDe(moi.id)
      await this.rappels.reprogrammerAlarme(this.effacementDe(g))
      return echec('envoi-impossible')
    }
    await this.rappels.reprogrammerAlarme(this.effacementDe(g))
    return { ok: true }
  }

  /** Confirmation depuis le mail : le seul secret du mail suffit, il vaut 48 h, et un second clic ne fait rien (409 déjà confirmée). */
  async confirmerMail(participant: string, jeton: string): Promise<Resultat> {
    const g = this.groupe()
    if (!g) return echec('introuvable')
    const ligne = this.sql
      .exec<{
        empreinte_confirmation: string | null
        mail_demande_le: number | null
        mail_confirme: number
      }>(
        'SELECT empreinte_confirmation, mail_demande_le, mail_confirme FROM participants WHERE id = ? AND mail IS NOT NULL',
        participant,
      )
      .toArray()[0]
    if (
      !ligne?.empreinte_confirmation ||
      !(await egalEnTempsConstant(ligne.empreinte_confirmation, await empreinteJeton(jeton)))
    ) {
      return echec('jeton')
    }
    // Le secret reste valable (sans effet) tant que l'adresse est gardée : qui le détient apprend
    // seulement que c'est déjà fait. Un faux secret, lui, reste un 401.
    if (ligne.mail_confirme === 1) return echec('deja-confirme')
    if ((ligne.mail_demande_le ?? 0) + DELAI_CONFIRMATION <= Date.now()) {
      this.rappels.effacerAdresseDe(participant)
      await this.rappels.reprogrammerAlarme(this.effacementDe(g))
      return echec('expire')
    }
    this.sql.exec('UPDATE participants SET mail_confirme = 1 WHERE id = ?', participant)
    await this.rappels.reprogrammerAlarme(this.effacementDe(g))
    return { ok: true }
  }

  /** Désinscription depuis le mail : le seul secret du mail suffit, et il ne donne rien d'autre. */
  async desabonner(participant: string, jeton: string): Promise<Resultat> {
    const g = this.groupe()
    if (!g) return echec('introuvable')
    const ligne = this.sql
      .exec<{ jeton_rappel: string | null }>(
        'SELECT jeton_rappel FROM participants WHERE id = ?',
        participant,
      )
      .toArray()[0]
    if (!ligne?.jeton_rappel || !(await egalEnTempsConstant(ligne.jeton_rappel, jeton))) {
      return echec('jeton')
    }
    this.rappels.effacerAdresseDe(participant)
    await this.rappels.reprogrammerAlarme(this.effacementDe(g))
    return { ok: true }
  }

  /**
   * L'organisateur change les infos de l'événement, date comprise. Les rappels repartent de la
   * nouvelle date (ceux déjà envoyés pour l'ancienne se renvoient pour la nouvelle) ; sans date,
   * plus aucun rappel n'est possible et les adresses sont effacées.
   */
  async modifierEvenement(
    empreinte: string,
    p: { evenement: string; dateEvenement: string | null },
  ): Promise<Resultat> {
    const g = this.groupe()
    if (!g) return echec('introuvable')
    if (g.jeton_organisateur !== empreinte) return echec('jeton')
    if (this.termine(g)) return echec('termine')
    this.sql.exec(
      'UPDATE groupe SET evenement = ?, date_evenement = ?',
      p.evenement,
      p.dateEvenement,
    )
    this.rappels.programmer(p.dateEvenement, Date.now())
    if (p.dateEvenement === null) this.rappels.effacerAdresses()
    await this.rappels.reprogrammerAlarme(this.echeanceEffacement(p.dateEvenement, g.cree_le))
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
           VALUES (?, MAX(
             (SELECT COALESCE(MAX(n), 0) FROM messages WHERE cible = ?),
             (SELECT COALESCE(MAX(dernier), 0) FROM plancher_fils WHERE cible = ?)
           ) + 1, ?, ?, ?)
           RETURNING n`,
          cible,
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

  /**
   * L'alarme sert plusieurs fois : expirer les adresses non confirmées, envoyer les rappels,
   * effacer les adresses après le dernier, puis tout effacer (voir worker/rappels.ts).
   */
  override async alarm(): Promise<void> {
    const g = this.groupe()
    if (!g) {
      await this.ctx.storage.deleteAll()
      return
    }
    const effacement = this.effacementDe(g)
    if (Date.now() >= effacement) {
      await this.ctx.storage.deleteAll()
      return
    }
    await this.rappels.traiter(g, effacement)
  }
}
