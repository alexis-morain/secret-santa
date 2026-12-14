import type { BoutonBot, EtatPartie, LangueBot, MessageBot } from './types'
import { MIN_INSCRITS } from './types'

/** Les textes des bots, sobres, en français et en anglais (la langue du client de chacun). */

const T = {
  fr: {
    locale: 'fr-FR',
    titre: 'Secret Santa',
    budget: (b: string) => `Budget : ${b}`,
    date: (d: string) => `Date : ${d}`,
    inscrits: (n: number, noms: string) => `Inscrits (${n}) : ${noms}`,
    aucun: 'personne pour l’instant',
    invite: `Appuie sur « Je participe ». Il faut au moins ${MIN_INSCRITS} inscrits pour tirer. Pas d’exclusions dans cette version.`,
    jeParticipe: 'Je participe',
    jeMeRetire: 'Je me retire',
    tirer: 'Tirer',
    annuler: 'Annuler',
    renvoyer: 'Renvoyer les messages',
    tire: (n: number) => `Tirage fait. ${n} participants : chacun a reçu son message privé.`,
    tireSauf: (n: number, noms: string) =>
      `Tirage fait. ${n} participants. Messages privés pas encore reçus : ${noms}.`,
    annulee: 'Partie annulée.',
    manquants: (noms: string, lien: string | null) =>
      `Avant de tirer, ${noms} doit${noms.includes(',') ? 'vent' : ''} d’abord ouvrir le bot en privé${lien ? ` : ${lien}` : ''}. Ensuite, appuie de nouveau sur « Tirer ».`,
    trop_peu: `Il faut au moins ${MIN_INSCRITS} inscrits pour tirer.`,
    seulOrganisateur: (nom: string) => `Seul·e ${nom} peut faire ça.`,
    dejaTiree: 'Le tirage est déjà fait.',
    partieFinie: 'Cette partie est terminée ou n’existe plus.',
    complet: 'La partie est complète.',
    inscritOk: 'Tu participes.',
    retire: 'Tu es retiré·e.',
    mpTirage: (cible: string) => `Secret Santa : tu offres un cadeau à ${cible}.`,
    mpBudget: (b: string) => `Budget : ${b}.`,
    mpDate: (d: string) => `Date : ${d}.`,
    mpSecret: 'Garde-le pour toi.',
    mpSite: (url: string) => `Pour organiser un tirage sans bot : ${url}`,
    mpInscription: 'Tu es inscrit·e au Secret Santa. Ton tirage arrivera ici.',
    dmImpossible:
      'Je ne peux pas t’écrire en privé. Autorise les messages privés des membres de ce serveur, puis appuie de nouveau sur « Je participe ».',
    dateRefusee: 'Cette date est passée ou invalide : la partie est créée sans date.',
    bienvenue:
      'Bonjour ! Je tire au sort les Secret Santa dans les groupes. Ajoute-moi à un groupe et écris /secretsanta. Tu recevras ton tirage ici.',
    ok: 'C’est bon : tu pourras recevoir ton tirage ici.',
    dansUnGroupe: 'Lance /secretsanta dans un groupe, pas ici.',
    aide: [
      'Secret Santa : /secretsanta [budget] [date]',
      'Exemple : /secretsanta 20 € 24/12/2026',
      'Chacun appuie sur « Je participe », puis la personne qui a lancé appuie sur « Tirer » (3 inscrits au moins).',
      'Chacun reçoit en privé le prénom de la personne à qui offrir. Le groupe voit seulement que le tirage est fait.',
      'Pas d’exclusions ni de messagerie dans cette version.',
      'Le bot lit les prénoms et garde les paires en clair jusqu’à 30 jours après la date (60 jours sans date).',
    ].join('\n'),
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
    tireSauf: (n: number, noms: string) =>
      `Draw done. ${n} people. Private messages not received yet: ${noms}.`,
    annulee: 'Game cancelled.',
    manquants: (noms: string, lien: string | null) =>
      `Before drawing, ${noms} must first open the bot in private${lien ? `: ${lien}` : ''}. Then press “Draw” again.`,
    trop_peu: `You need at least ${MIN_INSCRITS} people to draw.`,
    seulOrganisateur: (nom: string) => `Only ${nom} can do that.`,
    dejaTiree: 'The draw is already done.',
    partieFinie: 'This game is over or no longer exists.',
    complet: 'The game is full.',
    inscritOk: 'You’re in.',
    retire: 'You’re out.',
    mpTirage: (cible: string) => `Secret Santa: you’re buying a present for ${cible}.`,
    mpBudget: (b: string) => `Budget: ${b}.`,
    mpDate: (d: string) => `Date: ${d}.`,
    mpSecret: 'Keep it to yourself.',
    mpSite: (url: string) => `To run a draw without a bot: ${url}`,
    mpInscription: 'You’re in the Secret Santa. Your draw will arrive here.',
    dmImpossible:
      'I can’t message you privately. Allow direct messages from members of this server, then press “I’m in” again.',
    dateRefusee: 'That date is past or invalid: the game is created without a date.',
    bienvenue:
      'Hello! I draw Secret Santa names in groups. Add me to a group and type /secretsanta. You’ll get your draw here.',
    ok: 'All set: you can get your draw here.',
    dansUnGroupe: 'Run /secretsanta in a group, not here.',
    aide: [
      'Secret Santa: /secretsanta [budget] [date]',
      'Example: /secretsanta 20 € 24/12/2026',
      'Everyone presses “I’m in”, then whoever started the game presses “Draw” (3 people at least).',
      'Everyone gets, in private, the name of the person to buy for. The group only sees that the draw is done.',
      'No exclusions and no messaging in this version.',
      'The bot reads names and keeps the pairs in clear until 30 days after the date (60 days without a date).',
    ].join('\n'),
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

/**
 * Le message public d'une partie : titre, budget, date, inscrits, boutons. Jamais une paire.
 * `manquants` : ceux qui doivent ouvrir le bot en privé avant le tirage (dit dans un autre message).
 */
export function messagePartie(etat: EtatPartie): MessageBot {
  const t = T[etat.langue]
  const noms = etat.inscrits.map((i) => i.nom)
  const lignes: string[] = [t.titre]
  if (etat.budget) lignes.push(t.budget(etat.budget))
  if (etat.date) lignes.push(t.date(dateLisible(etat.date, etat.langue)))
  if (etat.etat === 'annulee') return { texte: [...lignes, '', t.annulee].join('\n'), boutons: [] }
  if (etat.etat === 'tiree') {
    const sans = etat.inscrits.filter((i) => !i.envoye).map((i) => i.nom)
    const bilan =
      sans.length === 0
        ? t.tire(etat.inscrits.length)
        : t.tireSauf(etat.inscrits.length, sans.join(', '))
    return {
      texte: [...lignes, '', bilan].join('\n'),
      boutons: sans.length === 0 ? [] : [[bouton('r', t.renvoyer, 'secondaire')]],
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
