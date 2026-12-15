import type { BoutonBot, EtatPartie, LangueBot, MessageBot, Plateforme, RaisonEchec } from './types'
import { MIN_INSCRITS } from './types'

/** Les textes des bots, sobres, neutres, en français et en anglais (la langue de chacun). */

const AIDE_FR = [
  'Secret Santa : /secretsanta [budget] [date] [fr|en]',
  'Exemple : /secretsanta 20 € 24/12/2026',
  `Chacun appuie sur « Je participe », puis la personne qui a lancé (ou un administrateur) appuie sur « Tirer » (${MIN_INSCRITS} participants au moins).`,
  'Chacun reçoit en privé le prénom de la personne à qui offrir. Le groupe voit seulement que le tirage est fait.',
  'Pas d’exclusions ni de messagerie dans cette version.',
  'Le bot lit les prénoms et garde les paires en clair jusqu’à 30 jours après le jour de l’événement (60 jours après la création sans date).',
].join('\n')

const AIDE_EN = [
  'Secret Santa: /secretsanta [budget] [date] [fr|en]',
  'Example: /secretsanta 20 € 24/12/2026',
  `Everyone presses “I’m in”, then whoever started the game (or an admin) presses “Draw” (${MIN_INSCRITS} people at least).`,
  'Everyone gets, in private, the name of the person to buy for. The group only sees that the draw is done.',
  'No exclusions and no messaging in this version.',
  'The bot reads names and keeps the pairs in clear until 30 days after the day of the event (60 days after creation without a date).',
].join('\n')

const T = {
  fr: {
    locale: 'fr-FR',
    titre: 'Secret Santa',
    budget: (b: string) => `Budget : ${b}`,
    date: (d: string) => `Date : ${d}`,
    inscrits: (n: number, noms: string) => `Inscrits (${n}) : ${noms}`,
    aucun: 'personne pour l’instant',
    invite: `Appuie sur « Je participe ». Il faut au moins ${MIN_INSCRITS} participants pour tirer. Pas d’exclusions dans cette version.`,
    jeParticipe: 'Je participe',
    jeMeRetire: 'Je me retire',
    tirer: 'Tirer',
    annuler: 'Annuler',
    renvoyer: 'Renvoyer les messages',
    tire: (n: number) => `Tirage fait. ${n} participants : chacun a reçu son message privé.`,
    tireSauf: (n: number) => `Tirage fait. ${n} participants.`,
    pasRecus: 'Messages privés pas reçus :',
    raison: { ferme: 'messages privés fermés', erreur: 'erreur d’envoi' },
    conseilTg: (lien: string | null) =>
      `Chaque personne concernée ouvre le bot en privé${lien ? ` (${lien})` : ''}, puis celui qui a lancé le tirage (ou un administrateur) appuie sur « Renvoyer les messages ».`,
    conseilDc:
      'Chaque personne concernée ouvre ses messages privés pour ce serveur, puis celui qui a lancé le tirage (ou un administrateur) appuie sur « Renvoyer les messages ».',
    annulee: 'Partie annulée.',
    manquants: (noms: string, lien: string | null) =>
      `Avant de tirer, il faut que ${noms} ouvre${noms.includes(',') ? 'nt' : ''} le bot en privé${lien ? ` : ${lien}` : ''}. Ensuite, appuie de nouveau sur « Tirer ».`,
    avisResolu: 'Tout le monde peut recevoir son message : le tirage est fait.',
    attente:
      'Telegram demande d’attendre un moment. Appuie de nouveau sur « Tirer » dans quelques secondes.',
    trop_peu: `Il faut au moins ${MIN_INSCRITS} participants pour tirer.`,
    seulOrganisateur: (nom: string) =>
      `Seuls ${nom} ou un administrateur du salon peuvent faire ça.`,
    dejaTiree: 'Le tirage est déjà fait.',
    pasTiree: 'Le tirage n’est pas encore fait.',
    partieFinie: 'Cette partie est terminée ou n’existe plus.',
    complet: 'La partie est complète.',
    inscritOk: 'Tu participes.',
    retire: 'Tu ne participes plus.',
    limite: 'Trop de parties lancées en peu de temps. Réessaie un peu plus tard.',
    mpTirage: (cible: string) => `Secret Santa : tu offres un cadeau à ${cible}.`,
    mpBudget: (b: string) => `Budget : ${b}.`,
    mpDate: (d: string) => `Date : ${d}.`,
    mpSecret: 'Garde-le pour toi.',
    mpSite: (url: string) => `Pour organiser un tirage sans bot : ${url}`,
    dateRefusee: 'Cette date est passée ou invalide : la partie est créée sans date.',
    bienvenue: [
      'Bonjour ! Je tire au sort les Secret Santa dans les groupes.',
      `Ajoute-moi à un groupe et écris /secretsanta : il faut ${MIN_INSCRITS} participants au moins, et il n’y a pas d’exclusions.`,
      'Je lis les prénoms et je garde les paires en clair jusqu’à 30 jours après le jour de l’événement. Tu recevras ton tirage ici.',
      'Écris /help pour le détail.',
    ].join('\n'),
    okPartie: (nom: string) =>
      `C’est bon : tu pourras recevoir ton tirage ici. Retourne dans le groupe (partie lancée par ${nom}) et appuie de nouveau sur « Tirer » si besoin.`,
    partieIntrouvable:
      'Cette partie n’existe plus ou est déjà tirée. Lance /secretsanta dans ton groupe.',
    dansUnGroupe: 'Lance /secretsanta dans un groupe, pas ici.',
    aide: AIDE_FR,
  },
  en: {
    locale: 'en-GB',
    titre: 'Secret Santa',
    budget: (b: string) => `Budget: ${b}`,
    date: (d: string) => `Date: ${d}`,
    inscrits: (n: number, noms: string) => `Signed up (${n}): ${noms}`,
    aucun: 'nobody yet',
    invite: `Press “I’m in”. You need at least ${MIN_INSCRITS} people to draw. No exclusions in this version.`,
    jeParticipe: 'I’m in',
    jeMeRetire: 'Leave',
    tirer: 'Draw',
    annuler: 'Cancel',
    renvoyer: 'Resend messages',
    tire: (n: number) => `Draw done. ${n} people: each got their private message.`,
    tireSauf: (n: number) => `Draw done. ${n} people.`,
    pasRecus: 'Private messages not received:',
    raison: { ferme: 'private messages closed', erreur: 'sending error' },
    conseilTg: (lien: string | null) =>
      `Each person concerned opens the bot in private${lien ? ` (${lien})` : ''}, then whoever started the draw (or an admin) presses “Resend messages”.`,
    conseilDc:
      'Each person concerned opens their private messages for this server, then whoever started the draw (or an admin) presses “Resend messages”.',
    annulee: 'Game cancelled.',
    manquants: (noms: string, lien: string | null) =>
      `Before drawing, ${noms} must open the bot in private${lien ? `: ${lien}` : ''}. Then press “Draw” again.`,
    avisResolu: 'Everyone can get their message: the draw is done.',
    attente: 'Telegram asks to wait a moment. Press “Draw” again in a few seconds.',
    trop_peu: `You need at least ${MIN_INSCRITS} people to draw.`,
    seulOrganisateur: (nom: string) => `Only ${nom} or a channel admin can do that.`,
    dejaTiree: 'The draw is already done.',
    pasTiree: 'The draw is not done yet.',
    partieFinie: 'This game is over or no longer exists.',
    complet: 'The game is full.',
    inscritOk: 'You’re in.',
    retire: 'You’re out.',
    limite: 'Too many games started in a short time. Try again a little later.',
    mpTirage: (cible: string) => `Secret Santa: you’re buying a present for ${cible}.`,
    mpBudget: (b: string) => `Budget: ${b}.`,
    mpDate: (d: string) => `Date: ${d}.`,
    mpSecret: 'Keep it to yourself.',
    mpSite: (url: string) => `To run a draw without a bot: ${url}`,
    dateRefusee: 'That date is past or invalid: the game is created without a date.',
    bienvenue: [
      'Hello! I draw Secret Santa names in groups.',
      `Add me to a group and type /secretsanta: you need ${MIN_INSCRITS} people at least, and there are no exclusions.`,
      'I read first names and keep the pairs in clear until 30 days after the day of the event. You’ll get your draw here.',
      'Type /help for details.',
    ].join('\n'),
    okPartie: (nom: string) =>
      `All set: you can get your draw here. Go back to the group (game started by ${nom}) and press “Draw” again if needed.`,
    partieIntrouvable:
      'That game no longer exists or is already drawn. Run /secretsanta in your group.',
    dansUnGroupe: 'Run /secretsanta in a group, not here.',
    aide: AIDE_EN,
  },
} as const

export const textesBot = (langue: LangueBot) => T[langue]

export const langueDe = (code: string | undefined | null): LangueBot =>
  /^en/i.test(code ?? '') ? 'en' : 'fr'

/** « 24 décembre 2026 » / « 24 December 2026 ». */
export function dateLisible(date: string, langue: LangueBot): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString(T[langue].locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

const bouton = (
  action: BoutonBot['action'],
  libelle: string,
  style: BoutonBot['style'],
): BoutonBot => ({ action, libelle, style })

export interface OptionsRendu {
  /** Telegram : l'adresse qui ouvre le bot en privé pour cette partie. */
  lienBot?: string | null
}

/**
 * Le message public d'une partie : titre, budget, date, inscrits, boutons. Jamais une paire. Après
 * le tirage, dit qui n'a pas reçu son message privé, pourquoi, et quoi faire.
 */
export function messagePartie(etat: EtatPartie, options: OptionsRendu = {}): MessageBot {
  const t = T[etat.langue]
  const noms = etat.inscrits.map((i) => i.nom)
  const lignes: string[] = [t.titre]
  if (etat.budget) lignes.push(t.budget(etat.budget))
  if (etat.date) lignes.push(t.date(dateLisible(etat.date, etat.langue)))
  if (etat.etat === 'annulee') return { texte: [...lignes, '', t.annulee].join('\n'), boutons: [] }
  if (etat.etat === 'tiree') {
    const sans = etat.inscrits.filter((i) => !i.envoye)
    if (sans.length === 0)
      return { texte: [...lignes, '', t.tire(etat.inscrits.length)].join('\n'), boutons: [] }
    const detail = sans
      .map((i) => `${i.nom} (${t.raison[(i.echec ?? 'erreur') satisfies RaisonEchec]})`)
      .join(', ')
    const conseil = etat.plateforme === 'tg' ? t.conseilTg(options.lienBot ?? null) : t.conseilDc
    return {
      texte: [
        ...lignes,
        '',
        t.tireSauf(etat.inscrits.length),
        `${t.pasRecus} ${detail}.`,
        conseil,
      ].join('\n'),
      boutons: [[bouton('r', t.renvoyer, 'secondaire')]],
    }
  }
  lignes.push(t.inscrits(noms.length, noms.length === 0 ? t.aucun : noms.join(', ')), '', t.invite)
  return {
    texte: lignes.join('\n'),
    boutons: [
      [bouton('j', t.jeParticipe, 'principal'), bouton('q', t.jeMeRetire, 'secondaire')],
      [bouton('t', t.tirer, 'principal'), bouton('a', t.annuler, 'danger')],
    ],
  }
}

/** Le message privé du tirage. */
export function messagePrive(
  langue: LangueBot,
  cible: string,
  budget: string | null,
  date: string | null,
  urlSite: string,
): string {
  const t = T[langue]
  const site = langue === 'en' ? `${urlSite}/en/` : `${urlSite}/`
  return [
    t.mpTirage(cible),
    ...(budget ? [t.mpBudget(budget)] : []),
    ...(date ? [t.mpDate(dateLisible(date, langue))] : []),
    t.mpSecret,
    '',
    t.mpSite(site),
  ].join('\n')
}

export type { Plateforme }
