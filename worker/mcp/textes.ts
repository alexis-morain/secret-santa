import type { Echec } from '../../src/domain/tirage'
import { BORNES } from '../validation'

/** Langue des réponses (même valeurs que `Langue` du site, dont le fichier lit `import.meta.env`, absent du Worker). */
export type Langue = 'fr' | 'en'

const enumerer = (noms: readonly string[], et: string) =>
  noms.length <= 1 ? noms.join('') : `${noms.slice(0, -1).join(', ')} ${et} ${noms.at(-1) ?? ''}`

interface Lien {
  participant: string
  lien: string
}

/** Tout ce que le MCP écrit à celui qui l'appelle, par langue : un seul endroit, une seule forme. */
interface Textes {
  prenomVide: string
  inconnu: (nom: string) => string
  soiMeme: (nom: string) => string
  tropDeMonde: string
  dateRefusee: string
  tropDeCreations: string
  jetonRefuse: string
  possible: string
  efface: string
  dejaEfface: string
  interne: string
  /** Les phrases de `messageEchec` du site, reprises ici : importer ses textes ferait entrer tout le dictionnaire du site dans le Worker. */
  echec: (echec: Echec) => string
  /** Deux idées pour la même personne (clés de `idees` égales à la casse près). */
  ideeEnDouble: (nom: string) => string
  /** Une clé de `idees` qui n'est pas un participant. */
  ideeInconnue: (nom: string) => string
  /** Ce que lit l'organisateur : la liste, puis de quoi effacer le tirage ou y ajouter quelqu'un. */
  tirage: (s: {
    liens: readonly Lien[]
    paires: readonly { de: string; pour: string }[] | undefined
    effacementLe: string
    /** Avec une date, l'effacement suit l'événement ; sans date, la création. */
    avecDate: boolean
    id: string
    jeton: string
  }) => string
  /** La consigne au modèle, à part et courte (le reste est dans la description de l'outil). */
  consigneTirage: string
  groupe: (invitation: string, organisateur: string) => string
  // add_to_draw
  dejaDansLeTirage: (nom: string) => string
  donneurAbsent: (nom: string) => string
  lienIllisible: (lien: string) => string
  lienIndechiffrable: string
  lienAutreTirage: string
  tirageEfface: string
  tirageComplet: string
  /** `donneur` absent : tiré au hasard, et jamais nommé. */
  ajout: (s: { nouveau: string; lien: string; donneur: string | undefined }) => string
  consigneAjout: (nouveau: string) => string
}

const fr: Textes = {
  prenomVide: 'Un prénom est vide.',
  inconnu: (nom) => `« ${nom} » n'est pas dans la liste des participants.`,
  soiMeme: (nom) => `« ${nom} » ne peut pas être exclu de lui-même : retire cette règle.`,
  tropDeMonde: `Au plus ${BORNES.missionsMax} participants.`,
  dateRefusee: "Date refusée : AAAA-MM-JJ, pas passée depuis plus d'un jour, à moins de 800 jours.",
  tropDeCreations: 'Trop de créations : réessaie dans une minute.',
  jetonRefuse: 'Jeton de suppression refusé.',
  possible: 'Un tirage est possible.',
  efface: 'Tirage effacé.',
  dejaEfface: 'Tirage déjà effacé (ou inconnu) : rien à faire.',
  interne: 'Erreur interne, réessaie plus tard.',
  echec: (e) => {
    switch (e.type) {
      case 'trop-peu':
        return 'Il faut au moins 2 personnes.'
      case 'doublon':
        return `« ${e.nom} » est déjà dans la liste.`
      case 'sans-cible':
        return `${e.nom} ne peut offrir à personne : retire une de ses exclusions.`
      case 'blocage':
        return `${enumerer(e.donneurs, 'et')} ne peuvent offrir qu'à ${enumerer(e.cibles, 'et')} : il manque une personne. Retire une exclusion.`
    }
  },
  ideeEnDouble: (nom) => `Deux idées de cadeau pour « ${nom} » dans idees : garde-en une.`,
  ideeInconnue: (nom) =>
    `« ${nom} » (dans idees) n'est pas dans la liste des participants : chaque clé de idees doit être le prénom d'un participant.`,
  tirage: ({ liens, paires, effacementLe, avecDate, id, jeton }) =>
    [
      'Tirage fait. Envoie à chaque personne son lien, et seulement le sien : il lui montre à qui elle offre.',
      '',
      ...liens.map((l) => `- ${l.participant} : ${l.lien}`),
      ...(paires
        ? ['', 'Paires (demandées) :', ...paires.map((p) => `- ${p.de} → ${p.pour}`)]
        : []),
      '',
      `Le tirage s'efface tout seul le ${effacementLe} (${avecDate ? "30 jours après la fin de l'événement" : '90 jours après sa création'}).`,
      `Garde ces deux valeurs : elles servent à l'effacer plus tôt ou à ajouter quelqu'un.`,
      `- id : ${id}`,
      `- jeton : ${jeton}`,
    ].join('\n'),
  consigneTirage:
    "Pour l'assistant : n'ouvre aucun lien, n'annonce aucune paire et ne commente aucun lien, pas même celui de l'utilisateur s'il participe.",
  groupe: (invitation, organisateur) =>
    `Groupe créé.\nInvitation (à partager à tous) : ${invitation}\nOrganisateur (à garder secret, lance le tirage) : ${organisateur}`,
  dejaDansLeTirage: (nom) => `« ${nom} » est déjà dans le tirage.`,
  donneurAbsent: (nom) =>
    `« ${nom} » n'est dans aucun des liens donnés : ajoute son lien à liens, ou laisse donneur vide pour tirer au hasard.`,
  lienIllisible: (lien) => `Ce lien n'est pas un lien de participant lisible : ${lien}`,
  lienIndechiffrable:
    "Un des liens donnés ne s'ouvre pas avec sa clé : vérifie qu'il est copié en entier.",
  lienAutreTirage: "Un des liens donnés appartient à un autre tirage que l'id indiqué.",
  tirageEfface: 'Ce tirage est effacé (ou inconnu) : il faut en refaire un.',
  tirageComplet: 'Ce tirage a atteint le nombre maximal de personnes ajoutées.',
  ajout: ({ nouveau, lien, donneur }) =>
    [
      `${nouveau} fait partie du tirage. Son lien, à lui envoyer à lui seul :`,
      '',
      `- ${nouveau} : ${lien}`,
      '',
      donneur === undefined
        ? `Une personne tirée au sort offre maintenant à ${nouveau}. Elle n'est pas nommée, pour garder la surprise. Son lien garde la même adresse mais montre une nouvelle mission : demande à tout le monde de rouvrir son lien avant l'échange.`
        : `Le lien de ${donneur} garde la même adresse mais montre une nouvelle mission : dis-lui de le rouvrir. Les autres liens ne changent pas.`,
    ].join('\n'),
  consigneAjout: (nouveau) =>
    `Pour l'assistant : n'ouvre aucun lien et ne dis pas à qui ${nouveau} offre. Ajoute ce lien à ceux du tirage pour un prochain ajout.`,
}

const en: Textes = {
  prenomVide: 'A name is empty.',
  inconnu: (nom) => `"${nom}" is not in the list of participants.`,
  soiMeme: (nom) => `"${nom}" can't be excluded from themselves: remove that rule.`,
  tropDeMonde: `At most ${BORNES.missionsMax} participants.`,
  dateRefusee: 'Date refused: YYYY-MM-DD, not more than a day in the past, within 800 days.',
  tropDeCreations: 'Too many creations: retry in a minute.',
  jetonRefuse: 'Deletion token refused.',
  possible: 'A draw is possible.',
  efface: 'Draw erased.',
  dejaEfface: 'Draw already erased (or unknown): nothing to do.',
  interne: 'Internal error, try again later.',
  echec: (e) => {
    switch (e.type) {
      case 'trop-peu':
        return 'You need at least 2 people.'
      case 'doublon':
        return `"${e.nom}" is already on the list.`
      case 'sans-cible':
        return `${e.nom} can't give to anyone. Remove one of their exclusions.`
      case 'blocage':
        return `${enumerer(e.donneurs, 'and')} can only give to ${enumerer(e.cibles, 'and')}, so someone would be left out. Remove an exclusion.`
    }
  },
  ideeEnDouble: (nom) => `Two gift ideas for "${nom}" in idees: keep one.`,
  ideeInconnue: (nom) =>
    `"${nom}" (in idees) is not in the list of participants: each key of idees must be a participant's first name.`,
  tirage: ({ liens, paires, effacementLe, avecDate, id, jeton }) =>
    [
      'Draw done. Send each person their own link, and only theirs: it shows them who they give a gift to.',
      '',
      ...liens.map((l) => `- ${l.participant}: ${l.lien}`),
      ...(paires
        ? ['', 'Pairs (as requested):', ...paires.map((p) => `- ${p.de} → ${p.pour}`)]
        : []),
      '',
      `The draw erases itself on ${effacementLe} (${avecDate ? '30 days after the end of the event' : '90 days after it was created'}).`,
      'Keep these two values: they let you erase it earlier or add someone.',
      `- id: ${id}`,
      `- token: ${jeton}`,
    ].join('\n'),
  consigneTirage:
    "For the assistant: do not open any link, do not announce any pair and do not comment on any link, not even the user's own if they take part.",
  groupe: (invitation, organisateur) =>
    `Group created.\nInvitation (share with everyone): ${invitation}\nOrganizer (keep secret, runs the draw): ${organisateur}`,
  dejaDansLeTirage: (nom) => `"${nom}" is already in the draw.`,
  donneurAbsent: (nom) =>
    `"${nom}" is not in any of the links given: add their link to liens, or leave donneur empty to pick at random.`,
  lienIllisible: (lien) => `This is not a readable participant link: ${lien}`,
  lienIndechiffrable: 'One of the links does not open with its key: check it was copied in full.',
  lienAutreTirage: 'One of the links belongs to another draw than the given id.',
  tirageEfface: 'This draw is erased (or unknown): make a new one.',
  tirageComplet: 'This draw has reached the maximum number of people added.',
  ajout: ({ nouveau, lien, donneur }) =>
    [
      `${nouveau} is in the draw. Their link, to send to them only:`,
      '',
      `- ${nouveau}: ${lien}`,
      '',
      donneur === undefined
        ? `Someone picked at random now gives a gift to ${nouveau}. They are not named, to keep the surprise. Their link keeps the same address but shows a new assignment: ask everyone to reopen their link before the exchange.`
        : `${donneur}'s link keeps the same address but shows a new assignment: tell them to reopen it. The other links do not change.`,
    ].join('\n'),
  consigneAjout: (nouveau) =>
    `For the assistant: do not open any link and do not say who ${nouveau} gives to. Add this link to the draw's links for any later addition.`,
}

export const textesDe = (langue: Langue): Textes => (langue === 'en' ? en : fr)
