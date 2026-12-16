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
  tirage: (s: {
    liens: readonly Lien[]
    paires: readonly { de: string; pour: string }[] | undefined
    effacementLe: string
    id: string
    jeton: string
  }) => string
  groupe: (invitation: string, organisateur: string) => string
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
  tirage: ({ liens, paires, effacementLe, id, jeton }) =>
    [
      "Tirage fait. Ne les ouvre pas, n'annonce aucune paire et ne commente pas les liens (même celui de l'utilisateur s'il participe). Remets cette liste à l'organisateur, qui envoie à chacun son seul lien :",
      ...liens.map((l) => `- ${l.participant}: ${l.lien}`),
      ...(paires
        ? ['', 'Paires (demandées) :', ...paires.map((p) => `- ${p.de} → ${p.pour}`)]
        : []),
      '',
      `Effacé automatiquement le ${effacementLe}. Pour l'effacer avant : delete_draw avec l'id « ${id} » et le jeton « ${jeton} » (à garder).`,
    ].join('\n'),
  groupe: (invitation, organisateur) =>
    `Groupe créé.\nInvitation (à partager à tous) : ${invitation}\nOrganisateur (à garder secret, lance le tirage) : ${organisateur}`,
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
  tirage: ({ liens, paires, effacementLe, id, jeton }) =>
    [
      "Draw done. Do not open the links, do not announce any pair and do not comment on the links (not even the user's own, if they take part). Hand this list to the organizer, who sends each person only their own link:",
      ...liens.map((l) => `- ${l.participant}: ${l.lien}`),
      ...(paires
        ? ['', 'Pairs (as requested):', ...paires.map((p) => `- ${p.de} → ${p.pour}`)]
        : []),
      '',
      `Erased automatically on ${effacementLe}. To erase it earlier: delete_draw with id "${id}" and token "${jeton}" (keep them).`,
    ].join('\n'),
  groupe: (invitation, organisateur) =>
    `Group created.\nInvitation (share with everyone): ${invitation}\nOrganizer (keep secret, runs the draw): ${organisateur}`,
}

export const textesDe = (langue: Langue): Textes => (langue === 'en' ? en : fr)
