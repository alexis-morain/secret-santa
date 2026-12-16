import { genererJeton } from '../src/crypto/groupe'
import { echeancesRappels, type EcheanceRappel, type TypeRappel } from '../src/domain/rappels'
import { clientMailPour } from './mail'

export { echeancesRappels, type EcheanceRappel, type TypeRappel }

/**
 * Rappels par mail du mode inscription : J-7 et J-1, vers 9 h à Paris, pour ceux qui ont laissé
 * une adresse ET l'ont confirmée. Le mail ne contient ni prénom, ni cible, ni lien secret : il dit
 * que l'événement approche et renvoie vers le lien personnel que l'inscrit a gardé. Ce fichier
 * porte tout ce qui touche aux rappels dans le Durable Object d'un groupe : textes, échéances,
 * confirmation, envoi, effacement des adresses.
 */

const JOUR = 86_400_000
const HEURE = 3_600_000
/** Une adresse non confirmée est effacée au bout de 48 h. */
export const DELAI_CONFIRMATION = 48 * HEURE
/** Un rappel qui n'est pas parti est retenté une heure plus tard, trois fois au plus. */
const DELAI_NOUVEL_ESSAI = HEURE
const ESSAIS_MAX = 3

export type LangueMail = 'fr' | 'en'

export interface Mail {
  sujet: string
  texte: string
}

/** La prochaine alarme : l'échéance la plus proche parmi rappels, expirations d'adresses et effacement. */
export function prochaineAlarme(
  attente: readonly EcheanceRappel[],
  effacement: number,
  autres: readonly number[] = [],
): number {
  return Math.min(effacement, ...attente.map((e) => e.echeance), ...autres)
}

const TEXTES = {
  fr: {
    sujet: { j7: 'Ton Secret Santa a lieu dans 7 jours', j1: 'Ton Secret Santa a lieu demain' },
    quand: { j7: 'dans 7 jours', j1: 'demain' },
    locale: 'fr-FR',
    ne_pas_repondre: 'Ne réponds pas à ce mail.',
    corps: (quand: string, date: string, lien: string) =>
      `Bonjour,\n\nTon Secret Santa a lieu ${quand}, le ${date}.\n\nOuvre ton lien personnel, celui que tu as gardé à ton inscription, pour retrouver ta cible et, si tu veux, écrire à ton Santa ou à ta cible. Ce mail ne contient ni ta cible ni ton lien : le lien contient la clé qui ouvre ton papier, et personne d’autre que toi ne l’a.\n\nTu ne veux plus de rappels ? Un clic suffit :\n${lien}`,
    corpsSansTirage: (quand: string, date: string, lien: string) =>
      `Bonjour,\n\nTon Secret Santa a lieu ${quand}, le ${date}, mais le tirage n’est pas encore fait : ton organisateur va le lancer. Une fois le tirage fait, ouvre ton lien personnel, celui que tu as gardé à ton inscription, pour retrouver ta cible. Ce mail ne contient ni ta cible ni ton lien.\n\nTu ne veux plus de rappels ? Un clic suffit :\n${lien}`,
    cibleChangee: {
      sujet: 'Ta cible Secret Santa a changé',
      corps: (lien: string) =>
        `Bonjour,\n\nQuelqu’un a rejoint ton Secret Santa après le tirage, et ta cible a changé. Ouvre ton lien personnel, celui que tu as gardé à ton inscription, pour la voir. Si tu avais déjà acheté un cadeau, parle-en à l’organisateur. Ce mail ne contient ni ta cible ni ton lien.\n\nTu ne veux plus de mails ? Un clic suffit :\n${lien}`,
    },
    confirmation: {
      sujet: 'Confirme tes rappels Secret Santa',
      de: (prenom: string) => `du Secret Santa de ${prenom}`,
      deSansPrenom: 'd’un Secret Santa',
      corps: (de: string, lien: string) =>
        `Bonjour,\n\nVeux-tu recevoir les rappels ${de} ?\n${lien}\n\nSi ce n’est pas toi, ignore ce mail : sans confirmation, ton adresse est effacée sous 48 h et aucun rappel n’est envoyé.`,
    },
  },
  en: {
    sujet: { j7: 'Your Secret Santa is in 7 days', j1: 'Your Secret Santa is tomorrow' },
    quand: { j7: 'in 7 days', j1: 'tomorrow' },
    locale: 'en-GB',
    ne_pas_repondre: 'Please don’t reply to this email.',
    corps: (quand: string, date: string, lien: string) =>
      `Hello,\n\nYour Secret Santa is ${quand}, on ${date}.\n\nOpen your personal link, the one you kept when you signed up, to find your target and, if you like, write to your Santa or your target. This email contains neither your target nor your link: the link holds the key that opens your note, and nobody but you has it.\n\nNo more reminders? One click is enough:\n${lien}`,
    corpsSansTirage: (quand: string, date: string, lien: string) =>
      `Hello,\n\nYour Secret Santa is ${quand}, on ${date}, but the draw hasn’t been done yet: your organiser is about to run it. Once it is done, open your personal link, the one you kept when you signed up, to find your target. This email contains neither your target nor your link.\n\nNo more reminders? One click is enough:\n${lien}`,
    cibleChangee: {
      sujet: 'Your Secret Santa name has changed',
      corps: (lien: string) =>
        `Hello,\n\nSomeone joined your Secret Santa after the draw, and your name has changed. Open your personal link, the one you kept when you signed up, to see it. If you’d already bought a gift, talk to the organiser. This email contains neither your target nor your link.\n\nNo more emails? One click is enough:\n${lien}`,
    },
    confirmation: {
      sujet: 'Confirm your Secret Santa reminders',
      de: (prenom: string) => `for ${prenom}’s Secret Santa`,
      deSansPrenom: 'for a Secret Santa',
      corps: (de: string, lien: string) =>
        `Hello,\n\nWould you like to get the reminders ${de}?\n${lien}\n\nIf this wasn’t you, ignore this email: without confirmation, your address is deleted within 48 hours and no reminder is sent.`,
    },
  },
} as const

export function composerRappel(p: {
  type: TypeRappel
  langue: LangueMail
  dateEvenement: string
  lienDesinscription: string
  /** Le tirage est-il fait ? Sinon, le mail ne renvoie pas vers une cible qui n'existe pas. */
  tire: boolean
}): Mail {
  const t = TEXTES[p.langue]
  const date = new Date(`${p.dateEvenement}T00:00:00Z`).toLocaleDateString(t.locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
  const corps = p.tire ? t.corps : t.corpsSansTirage
  return {
    sujet: t.sujet[p.type],
    texte: `${corps(t.quand[p.type], date, p.lienDesinscription)}\n\n${t.ne_pas_repondre}\n\nSecret Santa`,
  }
}

export function composerCibleChangee(p: { langue: LangueMail; lienDesinscription: string }): Mail {
  const t = TEXTES[p.langue]
  return {
    sujet: t.cibleChangee.sujet,
    texte: `${t.cibleChangee.corps(p.lienDesinscription)}\n\n${t.ne_pas_repondre}\n\nSecret Santa`,
  }
}

/** Le prénom de l'inscrit pour le corps du mail seulement : une ligne, sans lien, 40 caractères. */
function prenomPropre(prenom: string | undefined): string | undefined {
  const propre = (prenom ?? '')
    .replace(/https?:\/\/\S*/gi, '')
    .replace(/[\p{Cc}\p{Cf}<>]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return propre === '' ? undefined : Array.from(propre).slice(0, 40).join('')
}

export function composerConfirmation(p: {
  langue: LangueMail
  prenom?: string
  lienConfirmation: string
}): Mail {
  const t = TEXTES[p.langue].confirmation
  const prenom = prenomPropre(p.prenom)
  const de = prenom === undefined ? t.deSansPrenom : t.de(prenom)
  return {
    sujet: t.sujet,
    texte: `${t.corps(de, p.lienConfirmation)}\n\n${TEXTES[p.langue].ne_pas_repondre}\n\nSecret Santa`,
  }
}

interface LigneGroupe {
  date_evenement: string | null
  cree_le: number
  tire: number
  id_groupe: string | null
}

/** Un inscrit joignable par mail : de quoi composer le lien et les en-têtes de désinscription. */
export type Destinataire = {
  id: string
  mail: string
  langue: string | null
  jeton_rappel: string
}
type LigneInscrit = Destinataire

const EFFACER_ADRESSE = `mail = NULL, mail_cle = NULL, langue = NULL, jeton_rappel = NULL,
  jeton_confirmation = NULL, empreinte_confirmation = NULL, mail_demande_le = NULL, mail_confirme = 0`

/** Le moteur des rappels d'un groupe : lit et écrit dans le stockage SQLite du Durable Object. */
export class MoteurRappels {
  constructor(
    private readonly ctx: DurableObjectState,
    private readonly env: Env,
  ) {}

  private get sql() {
    return this.ctx.storage.sql
  }

  creerTables(): void {
    // Un rappel par type ; `envois` retient qui l'a déjà reçu (jamais deux fois le même).
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS rappels (
        type TEXT PRIMARY KEY,
        echeance INTEGER NOT NULL,
        essais INTEGER NOT NULL DEFAULT 0,
        fait INTEGER NOT NULL DEFAULT 0
      )`)
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS envois (
        type TEXT NOT NULL,
        participant TEXT NOT NULL,
        PRIMARY KEY (type, participant)
      )`)
  }

  /** (Re)programme les rappels d'une date : les anciens, et ce qui était déjà envoyé, repartent de zéro. */
  programmer(dateEvenement: string | null, maintenant: number): void {
    this.sql.exec('DELETE FROM rappels')
    this.sql.exec('DELETE FROM envois')
    for (const r of echeancesRappels(dateEvenement, maintenant)) {
      this.sql.exec('INSERT INTO rappels (type, echeance) VALUES (?, ?)', r.type, r.echeance)
    }
  }

  /** Des rappels restent-ils à envoyer ? Sinon, une adresse ne servirait à rien. */
  resteDesRappels(): boolean {
    return (
      this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM rappels WHERE fait = 0').one().n > 0
    )
  }

  /** Minimisation : plus aucun rappel à envoyer, toutes les adresses partent. */
  effacerAdresses(): void {
    this.sql.exec(`UPDATE participants SET ${EFFACER_ADRESSE}`)
  }

  effacerAdresseDe(id: string): void {
    this.sql.exec(`UPDATE participants SET ${EFFACER_ADRESSE} WHERE id = ?`, id)
  }

  private purgerNonConfirmees(maintenant: number): void {
    this.sql.exec(
      `UPDATE participants SET ${EFFACER_ADRESSE}
       WHERE mail IS NOT NULL AND mail_confirme = 0 AND mail_demande_le <= ?`,
      maintenant - DELAI_CONFIRMATION,
    )
  }

  /** La prochaine alarme du groupe : rappel, expiration d'une adresse non confirmée, ou effacement. */
  async reprogrammerAlarme(effacement: number): Promise<void> {
    const attente = this.sql
      .exec<{ type: TypeRappel; echeance: number }>(
        'SELECT type, echeance FROM rappels WHERE fait = 0',
      )
      .toArray()
    const expirations = this.sql
      .exec<{ t: number }>(
        'SELECT mail_demande_le + ? AS t FROM participants WHERE mail IS NOT NULL AND mail_confirme = 0',
        DELAI_CONFIRMATION,
      )
      .toArray()
      .map((l) => l.t)
    await this.ctx.storage.setAlarm(prochaineAlarme(attente, effacement, expirations))
  }

  private base(): string {
    return this.env.URL_PUBLIQUE
  }

  /** Le mail de confirmation : un lien, le prénom de l'inscrit s'il l'a donné, rien d'autre. */
  async envoyerConfirmation(p: {
    groupe: string
    participant: string
    mail: string
    langue: LangueMail
    jetonConfirmation: string
    prenom?: string
  }): Promise<void> {
    const { sujet, texte } = composerConfirmation({
      langue: p.langue,
      lienConfirmation: `${this.base()}/#c.${p.groupe}.${p.participant}.${p.jetonConfirmation}`,
      ...(p.prenom !== undefined && { prenom: p.prenom }),
    })
    await clientMailPour(this.env).envoyer({
      de: this.env.MAIL_EXPEDITEUR,
      a: p.mail,
      sujet,
      texte,
    })
  }

  nouveauJeton(): string {
    return genererJeton()
  }

  /**
   * L'alarme : expiration des adresses non confirmées, envoi des rappels dus aux adresses
   * confirmées, effacement des adresses après le dernier rappel, puis prochaine alarme.
   */
  async traiter(g: LigneGroupe, effacement: number): Promise<void> {
    const maintenant = Date.now()
    this.purgerNonConfirmees(maintenant)
    const finEvenement =
      g.date_evenement === null ? 0 : Date.parse(`${g.date_evenement}T00:00:00Z`) + JOUR
    const dus = this.sql
      .exec<{ type: TypeRappel; essais: number }>(
        'SELECT type, essais FROM rappels WHERE fait = 0 AND echeance <= ? ORDER BY echeance',
        maintenant,
      )
      .toArray()
    const client = clientMailPour(this.env)
    for (const rappel of dus) {
      // L'événement est fini : un rappel en retard ne sert plus à rien.
      if (maintenant >= finEvenement) {
        this.sql.exec('UPDATE rappels SET fait = 1 WHERE type = ?', rappel.type)
        continue
      }
      const destinataires = this.sql
        .exec<LigneInscrit>(
          `SELECT id, mail, langue, jeton_rappel FROM participants
           WHERE mail IS NOT NULL AND mail_confirme = 1 AND jeton_rappel IS NOT NULL
             AND id NOT IN (SELECT participant FROM envois WHERE type = ?)`,
          rappel.type,
        )
        .toArray()
      let echecs = 0
      for (const d of destinataires) {
        try {
          await client.envoyer(this.composerMail(g, rappel.type, d))
          this.sql.exec(
            'INSERT OR IGNORE INTO envois (type, participant) VALUES (?, ?)',
            rappel.type,
            d.id,
          )
        } catch {
          echecs += 1
        }
      }
      if (echecs === 0 || rappel.essais + 1 >= ESSAIS_MAX) {
        this.sql.exec('UPDATE rappels SET fait = 1 WHERE type = ?', rappel.type)
      } else {
        this.sql.exec(
          'UPDATE rappels SET essais = essais + 1, echeance = ? WHERE type = ?',
          maintenant + DELAI_NOUVEL_ESSAI,
          rappel.type,
        )
      }
    }
    // Après le dernier rappel (J-1 envoyé, ou abandonné), plus aucune adresse n'est gardée.
    if (!this.resteDesRappels()) this.effacerAdresses()
    await this.reprogrammerAlarme(effacement)
  }

  private lienDesinscription(g: LigneGroupe, d: LigneInscrit): string {
    return `${this.base()}/#r.${g.id_groupe ?? ''}.${d.id}.${d.jeton_rappel}`
  }

  private entetesDesinscription(g: LigneGroupe, d: LigneInscrit): Record<string, string> {
    return {
      // Désinscription en un clic des messageries (RFC 8058) : un POST, jamais un simple GET.
      'List-Unsubscribe': `<${this.base()}/api/groupes/${g.id_groupe ?? ''}/rappels/${d.id}/${d.jeton_rappel}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    }
  }

  private composerMail(g: LigneGroupe, type: TypeRappel, d: LigneInscrit) {
    const { sujet, texte } = composerRappel({
      type,
      langue: d.langue === 'en' ? 'en' : 'fr',
      dateEvenement: g.date_evenement ?? '',
      lienDesinscription: this.lienDesinscription(g, d),
      tire: g.tire === 1,
    })
    return {
      de: this.env.MAIL_EXPEDITEUR,
      a: d.mail,
      sujet,
      texte,
      entetes: this.entetesDesinscription(g, d),
    }
  }

  /**
   * Prévient celui dont la cible vient de changer, s'il a une adresse confirmée. Le mail ne dit
   * rien de la cible. Un échec ne remonte pas : l'inscription du nouveau est déjà faite, on
   * journalise seulement qu'un envoi a échoué (ni adresse, ni prénom, ni identifiant).
   */
  async prevenirCibleChangee(
    g: LigneGroupe,
    a: {
      id: string
      mail: string | null
      mail_confirme: number
      langue: string | null
      jeton_rappel: string | null
    },
  ): Promise<void> {
    if (a.mail === null || a.mail_confirme !== 1 || a.jeton_rappel === null) return
    const d: LigneInscrit = {
      id: a.id,
      mail: a.mail,
      langue: a.langue,
      jeton_rappel: a.jeton_rappel,
    }
    const { sujet, texte } = composerCibleChangee({
      langue: d.langue === 'en' ? 'en' : 'fr',
      lienDesinscription: this.lienDesinscription(g, d),
    })
    try {
      await clientMailPour(this.env).envoyer({
        de: this.env.MAIL_EXPEDITEUR,
        a: d.mail,
        sujet,
        texte,
        entetes: this.entetesDesinscription(g, d),
      })
    } catch {
      console.error(JSON.stringify({ message: 'mail-cible-changee-echec' }))
    }
  }
}
