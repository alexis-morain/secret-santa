import { formaterDateEn, formaterDateFr } from './dates'
import type { TextesGroupe } from './groupe'
import type { Langue } from './langue'

const N = ' '

function enumerer(noms: readonly string[], et: string): string {
  if (noms.length <= 1) return noms.join('')
  return `${noms.slice(0, -1).join(', ')} ${et} ${noms.at(-1) ?? ''}`
}

/** Tous les textes de l'interface. Le français fait référence : l'anglais doit avoir les mêmes clés. */
export const fr = {
  langue: 'fr' as Langue,
  autreLangue: { nom: 'English', code: 'en' as Langue },
  titrePage: 'Secret Santa : tirage au sort entre amis, sans compte',
  sousTitre: 'Tirage au sort entre amis, sans compte',
  accueil: {
    commencer: 'J’écris tous les prénoms',
    inscription: 'Chacun s’inscrit lui-même',
    imageForet:
      'Carte de Noël viennoise de 1907 : un petit sapin aux bougies allumées et un père Noël assis près de son sac, dans une forêt bleue et noire.',
    imageAnge:
      'Carte de Noël de 1910 : un ange en robe blanche porte un sapin chargé de boules au-dessus d’un village enneigé.',
    imageGravure:
      'Gravure de 1859 pour Noël : un bal d’enfants dans un salon, une crèche au centre et deux scènes de rue, sous une couronne de houx.',
    imageLautrec:
      'Lithographie de 1896 : un homme en veste dansant avec un banjo et une coupe de champagne, devant un chat noir hérissé.',
    fonctionnement: {
      titre: 'Comment ça marche',
      chapo:
        'Deux façons de faire. Tu écris les prénoms toi-même : le tirage se fait dans ton navigateur, les prénoms ne partent jamais, et chaque lien court ouvre un texte chiffré que le serveur garde sans pouvoir le lire. Ou chacun s’inscrit lui-même : le serveur garde alors des données chiffrées, effacées 30 jours après l’événement.',
      nuance:
        'Dans les deux cas, le serveur voit la date de l’événement (pour programmer l’effacement), le nombre de participants et les horaires, jamais les prénoms ni les clés. Avec l’inscription, il voit aussi qui offre à qui sous forme d’identifiants anonymes, et garde en clair l’adresse mail de ceux qui demandent un rappel. Le mode soirée n’envoie rien de plus.',
      nuanceSuite: 'Tous les détails sont sur la page [Confidentialité](#confidentialite).',
      avant: 'Pour toi, qui organises',
      chacun: 'Pour chacun des autres',
      lignes: {
        ecrire: 'Tu écris les prénoms et les exclusions',
        tirer: 'Tu lances le tirage',
        envoyer: 'Tu envoies son lien à chacun',
        ouvrir: 'Il ouvre son lien',
        deplier: 'Il déplie son papier',
      },
      fin: 'Chacun sa cible, et personne d’autre',
    },
  },
  pied: {
    avant: 'Un projet d’',
    apres:
      '. Les prénoms ne quittent jamais ton navigateur : le serveur ne garde que des textes chiffrés, illisibles sans tes liens, effacés 30 jours après l’événement. Le ',
    apresAccueil:
      '. Si tu écris les prénoms toi-même, ils ne quittent jamais ton navigateur : le serveur ne garde que des textes chiffrés, illisibles sans tes liens. Si chacun s’inscrit, il garde des données chiffrées, la date de l’événement, le nombre d’inscrits et les horaires. Effacement 30 jours après l’événement. Le ',
    apresSoiree:
      '. Le mode soirée n’envoie rien de plus : les prénoms ne quittent jamais ce navigateur. Le ',
    apresInscription:
      '. Le serveur ne garde que des données chiffrées qu’il ne peut pas lire (prénoms, idées, messages), effacées 30 jours après l’événement. Il voit la date de l’événement, le nombre d’inscrits et les horaires. Une adresse mail laissée pour les rappels y est gardée en clair. Le ',
    code: 'code est ouvert',
    fin: '.',
    images: 'Images',
    imagesAide: 'Cartes et photographies anciennes du domaine public.',
    anonyme: 'photographie anonyme',
    vers: 'vers ',
    domainePublic: 'domaine public',
    imageDe: 'Le père Noël, photographie de 1895.',
    menuLegal: 'Informations légales',
    mentions: 'Mentions légales',
    confidentialite: 'Confidentialité',
  },
  evenement: {
    date: 'Date',
    lieu: 'Lieu',
    budget: 'Budget',
    notes: 'Notes',
    formaterDate: formaterDateFr,
    lieuVide: 'Surprise',
    budgetVide: 'Libre',
  },
  organisateur: {
    choixAide: `«${N}Chacun s’inscrit lui-même${N}»${N}: tu partages un lien, chacun note son prénom et son idée de cadeau, et tu ne vois jamais qui tire qui.`,

    titre: 'Prépare le tirage',
    chapo:
      'Écris les prénoms, ajoute les couples qui ne doivent pas se tirer, puis lance le tirage. Chacun reçoit un lien qui ne montre que sa cible.',
    echange: 'L’échange',
    lieuExemple: 'chez Maman',
    budgetExemple: `20${N}€`,
    notesEtiquette: 'Notes pour tout le monde',
    notesExemple: 'Pas de chocolat, on ouvre les cadeaux après le dessert.',
    participants: (n: number) => `Participants (${n})`,
    nomParticipant: 'Nom du participant',
    ajouter: 'Ajouter',
    doublon: (nom: string) => `«${N}${nom}${N}» est déjà dans la liste.`,
    chapeauVide: 'Le chapeau est vide. Ajoute au moins deux prénoms.',
    retirer: (nom: string) => `Retirer ${nom}`,
    navigateurSansChiffrement:
      'Ce navigateur ne sait pas chiffrer les liens. Ouvre la page dans un navigateur récent (Safari, Chrome, Firefox).',
    lancer: 'Lancer le tirage',
    stockageRefuse: `Ce navigateur ne garde pas ce groupe (navigation privée${N}?)${N}: garde la page ouverte jusqu’à ce que tous les liens soient envoyés.`,
    effacer: 'Effacer ce groupe',
    confirmerEffacer: `Effacer ce groupe de ce navigateur${N}? Participants, exclusions, tirage et liens seront supprimés.`,
    confirmerEffacerServeur: `Effacer ce groupe de ce navigateur${N}? Participants, exclusions, tirage et liens seront supprimés, et le tirage sera aussi supprimé du serveur${N}: les liens déjà envoyés ne marcheront plus.`,
    tirageServeur:
      'Pour raccourcir les liens, le tirage chiffré est gardé par le serveur jusqu’à 30 jours après l’événement. Il ne peut pas le lire : prénoms, clés et paires n’y sont jamais envoyés.',
    suppressionEchouee: (date: string) =>
      `Le serveur n’a pas pu être joint${N}: le tirage y sera effacé automatiquement le ${date}.`,
    confirmerRefaire: `Refaire le tirage${N}? Les liens déjà envoyés montreront encore l’ancienne cible${N}: il faudra renvoyer les nouveaux à tout le monde, et le suivi des envois repart à zéro.`,
    confirmerRefaireServeur: `Refaire le tirage${N}? Les liens déjà envoyés cesseront de fonctionner (« lien expiré ou effacé »)${N}: il faudra renvoyer les nouveaux à tout le monde, et le suivi des envois repart à zéro.`,
    reprendre: 'Reprendre un groupe d’une année passée',
    reprendreAide:
      'Le fichier gardé l’an dernier : prénoms, exclusions, et les paires tirées sans les montrer.',
    fichierIllisible: 'Ce fichier n’est pas un groupe Secret Santa.',
    fichierVersion: 'Ce fichier vient d’une version plus récente de l’appli. Recharge la page.',
    confirmerRemplacer: `Remplacer le groupe en cours par celui du fichier${N}?`,
    fichierTropGros: 'Ce fichier est trop gros pour être un groupe Secret Santa.',
    repris: (participants: number, annee: string | null) =>
      `Groupe repris${N}: ${participants} participants${annee ? `, tirage de ${annee} gardé` : ''}. Choisis la date de cette année.`,
    eviter: 'Pas la même personne que l’an dernier',
    eviterAide: (paires: number, annee: string) =>
      `${paires} paire${paires > 1 ? 's' : ''} du tirage de ${annee} ne ressortir${paires > 1 ? 'ont' : 'a'} pas.`,
    eviterBloque: `C’est l’option «${N}Pas la même personne que l’an dernier${N}» qui bloque${N}: décoche-la ou ajoute quelqu’un.`,
    telecharger: 'Télécharger ce groupe',
    idees: 'Idées de cadeaux (facultatif)',
    ideesAide:
      'Une idée ou le lien d’une liste pour chacun. Seule la personne qui le tire la verra, dans son lien.',
    ideePour: (nom: string) => `Idée pour ${nom}`,
    ideeExemple: 'un livre, ou https://… vers sa liste',
  },
  echecs: {
    tropPeu: 'Il faut au moins 2 personnes.',
    doublon: (nom: string) => `«${N}${nom}${N}» est déjà dans la liste.`,
    sansCible: (nom: string) =>
      `${nom} ne peut offrir à personne${N}: retire une de ses exclusions.`,
    blocage: (donneurs: readonly string[], cibles: readonly string[]) =>
      `${enumerer(donneurs, 'et')} ne peuvent offrir qu’à ${enumerer(cibles, 'et')}${N}: il manque une personne. Retire une exclusion.`,
  },
  exclusions: {
    titre: 'Exclusions',
    aide: 'Pour éviter qu’un couple ou deux colocs se tirent entre eux.',
    qui: 'Qui',
    quiChoix: 'Qui…',
    verbe: 'ne tire pas',
    cible: 'Personne à ne pas tirer',
    cibleChoix: 'Personne…',
    couple: 'Dans les deux sens (couple)',
    ajouter: 'Ajouter l’exclusion',
    ligneCouple: (a: string, b: string) => `${a} et ${b} ne se tirent pas`,
    ligneSimple: (a: string, b: string) => `${a} ne tire pas ${b}`,
    retirer: (ligne: string) => `Retirer${N}: ${ligne}`,
  },
  resultats: {
    titre: 'Tirage prêt',
    chapo: `Envoie à chacun son lien${N}: il ne montre que sa cible à lui. Coche «${N}Envoyé${N}» une fois le message parti. Sur ordinateur, «${N}Copier le lien${N}» marche partout.`,
    compteur: (envoyes: number, total: number) => {
      const s = envoyes > 1 ? 's' : ''
      return `${envoyes} lien${s} envoyé${s} sur ${total}`
    },
    repliInjoignable:
      'Les liens courts n’ont pas pu être créés (serveur injoignable ou occupé). Voici des liens plus longs : ils marchent pareil et rien n’est perdu.',
    repliRefuse:
      'Le serveur a refusé ce tirage : des liens plus longs ont été utilisés. Ils marchent pareil et rien n’est perdu.',
    envoye: 'Envoyé',
    partager: 'Partager',
    mail: 'Mail',
    copier: 'Copier le lien',
    copie: 'Lien copié',
    copieImpossible: `Copie impossible, sélectionne le lien${N}:`,
    memePiece: `Tout le monde est dans la même pièce${N}?`,
    memePieceAide: `Pas besoin d’envoyer de liens${N}: le téléphone passe de main en main.`,
    soiree: 'Mode soirée',
    refaire: 'Refaire le tirage',
    anProchain: 'L’an prochain',
    garder: 'Garder ce groupe pour l’an prochain',
    garderAide:
      'Télécharge un fichier à reprendre l’an prochain pour ne pas retomber sur les mêmes paires. Il ne contient pas les liens, et les paires y sont brouillées, pas secrètes : ne l’ouvre pas et ne le fais pas circuler.',
  },
  partage: {
    titre: 'Secret Santa',
    sujetMail: 'Ton Secret Santa',
    message: (destinataire: string, url: string) =>
      `${destinataire}, ton papier du Secret Santa est arrivé. Il dit à qui tu offres un cadeau, ouvre-le seul${N}:\n${url}`,
  },
  soiree: {
    titre: 'Mode soirée',
    aide: 'Passe le téléphone. Chacun touche son prénom, regarde sa cible sans la montrer, puis la cache avant de passer au suivant.',
    fin: `Tout le monde a vu sa cible. Bonne soirée${N}!`,
    compteur: (vus: number, total: number) => `${vus} sur ${total} ont vu leur cible`,
    dejaVuEtiquette: (nom: string) => `${nom}, déjà vu`,
    question: (nom: string) => `Tu es bien ${nom}${N}?`,
    dejaVu: (nom: string) => `${nom} a déjà vu sa cible. Tu peux la revoir si tu l’as oubliée.`,
    oui: 'Oui, c’est moi',
    non: 'Non, retour',
    tuOffres: (nom: string) => `${nom}, tu offres à…`,
    cacher: 'J’ai vu, je cache',
    quitter: 'Quitter le mode soirée',
  },
  revelation: {
    ouverture: 'Ouverture du lien…',
    illisibleTitre: 'Ce lien est illisible',
    illisible:
      'Il a sans doute été coupé en le copiant. Demande-le à nouveau à la personne qui organise.',
    injoignableTitre: 'Le serveur ne répond pas',
    injoignable: `Ton lien est bon, mais le serveur qui garde ton papier ne répond pas. Vérifie ta connexion et réessaie.`,
    reessayer: 'Réessayer',
    expireTitre: 'Ce lien a expiré ou a été effacé',
    expire:
      'Les papiers sont effacés 30 jours après l’événement, ou quand l’organisateur efface son groupe. Demande-lui un nouveau lien.',
    navigateurTitre: 'Ce navigateur ne sait pas ouvrir ce lien',
    navigateur: 'Ouvre-le dans un navigateur récent (Safari, Chrome, Firefox).',
    titre: 'Ton papier est arrivé',
    chapo: 'Le tirage est fait. Ce papier dit à qui tu offres un cadeau.',
    pourQui: (nom: string) => `Ce lien est pour ${nom}. Si ce n’est pas toi, ne l’ouvre pas.`,
    surLePapier: (nom: string) => `Pour ${nom}`,
    deplier: 'Déplier le papier',
    tuOffres: 'Tu offres un cadeau à',
    secret: 'Garde-le pour toi jusqu’au jour J.',
    organiser: 'Organiser mon propre tirage',
    envie: 'Son idée de cadeau',
    voirListe: 'Voir sa liste',
  },
}

/** Les textes du mode inscription sont dans `groupe.ts` : leur chargement se fait avec ses écrans. */
export type TextesBase = typeof fr
export type Textes = TextesBase & { groupe: TextesGroupe }

export const en: TextesBase = {
  langue: 'en',
  autreLangue: { nom: 'Français', code: 'fr' },
  titrePage: 'Secret Santa: draw names with friends, no account',
  sousTitre: 'Draw names with friends, no account',
  accueil: {
    commencer: 'I write all the names',
    inscription: 'Everyone signs up themselves',
    imageForet:
      'A 1907 Viennese Christmas card: a small fir with lit candles and Father Christmas sitting by his sack, in a blue and black forest.',
    imageAnge:
      'A 1910 Christmas card: an angel in a white gown carries a tree hung with baubles over a snowy village.',
    imageGravure:
      'An 1859 Christmas engraving: children dancing in a drawing room, a nativity at the centre and two street scenes, under a wreath of holly.',
    imageLautrec:
      'An 1896 lithograph: a man in a jacket dancing with a banjo and a glass of champagne, facing an arched-back black cat.',
    fonctionnement: {
      titre: 'How it works',
      chapo:
        'Two ways to do it. You write the names yourself: the draw happens in your browser, names never leave it, and each short link opens an encrypted text the server keeps without being able to read it. Or everyone signs up themselves: the server then keeps encrypted data, deleted 30 days after the event.',
      nuance:
        'Either way, the server sees the event date (to schedule the deletion), the number of participants and the times, never the names or the keys. With sign-ups it also sees who gives to whom as anonymous identifiers, and keeps in clear the email address of those who ask for a reminder. Party mode sends nothing more.',
      nuanceSuite: 'Every detail is on the [Privacy](#confidentialite) page.',
      avant: 'For you, the organiser',
      chacun: 'For everyone else',
      lignes: {
        ecrire: 'You write the names and the exclusions',
        tirer: 'You run the draw',
        envoyer: 'You send each person their link',
        ouvrir: 'They open their link',
        deplier: 'They unfold their paper',
      },
      fin: 'Everyone gets their own target, and nobody else’s',
    },
  },
  pied: {
    avant: 'A project by ',
    apres:
      '. Names never leave your browser: the server only keeps encrypted texts, unreadable without your links, deleted 30 days after the event. The ',
    apresAccueil:
      '. If you write the names yourself, they never leave your browser: the server only keeps encrypted texts, unreadable without your links. If everyone signs up, it keeps encrypted data, the event date, the number of sign-ups and the times. Deletion 30 days after the event. The ',
    apresSoiree: '. Party mode sends nothing more: names never leave this browser. The ',
    apresInscription:
      '. The server only keeps encrypted data it cannot read (names, ideas, messages), deleted 30 days after the event. It sees the event date, the number of sign-ups and the times. An email address left for reminders is kept there in clear. The ',
    code: 'code is open',
    fin: '.',
    images: 'Pictures',
    imagesAide: 'Old cards and photographs from the public domain.',
    anonyme: 'anonymous photograph',
    vers: 'c. ',
    domainePublic: 'public domain',
    imageDe: 'Father Christmas, a photograph from 1895.',
    menuLegal: 'Legal information',
    mentions: 'Legal notice',
    confidentialite: 'Privacy',
  },
  evenement: {
    date: 'Date',
    lieu: 'Venue',
    budget: 'Budget',
    notes: 'Notes',
    formaterDate: formaterDateEn,
    lieuVide: 'Surprise',
    budgetVide: 'No limit',
  },
  organisateur: {
    choixAide: `“Everyone signs up” means you share a link, each person adds their name and a gift idea, and you never see who draws whom.`,

    titre: 'Set up the draw',
    chapo:
      'Add the names, add any couples who shouldn’t draw each other, then draw. Everyone gets a link that only shows who they’re buying for.',
    echange: 'The exchange',
    lieuExemple: 'at Mum’s',
    budgetExemple: '£20',
    notesEtiquette: 'Notes for everyone',
    notesExemple: 'No chocolate, presents after pudding.',
    participants: (n: number) => `Participants (${n})`,
    nomParticipant: 'Participant name',
    ajouter: 'Add',
    doublon: (nom: string) => `‘${nom}’ is already on the list.`,
    chapeauVide: 'The hat is empty. Add at least two names.',
    retirer: (nom: string) => `Remove ${nom}`,
    navigateurSansChiffrement:
      'This browser can’t encrypt the links. Open the page in a recent browser (Safari, Chrome, Firefox).',
    lancer: 'Draw names',
    stockageRefuse:
      'This browser won’t keep this group (private browsing?). Keep the page open until every link has been sent.',
    effacer: 'Delete this group',
    confirmerEffacer:
      'Delete this group from this browser? Participants, exclusions, draw and links will be removed.',
    confirmerEffacerServeur:
      'Delete this group from this browser? Participants, exclusions, draw and links will be removed, and the draw will also be deleted from the server: links you’ve already sent will stop working.',
    tirageServeur:
      'To keep links short, the encrypted draw is held by the server until 30 days after the event. It can’t read it: names, keys and pairs are never sent to it.',
    suppressionEchouee: (date: string) =>
      `The server couldn’t be reached: the draw will be deleted there automatically on ${date}.`,
    confirmerRefaire:
      'Draw again? Links you’ve already sent will still show the old name, so you’ll need to send the new ones to everyone. The sent list starts over.',
    confirmerRefaireServeur:
      'Draw again? Links you’ve already sent will stop working (“link expired or deleted”), so you’ll need to send the new ones to everyone. The sent list starts over.',
    reprendre: 'Reuse a group from a past year',
    reprendreAide:
      'The file you kept last year: names, exclusions, and who drew whom, kept hidden.',
    fichierIllisible: 'This file isn’t a Secret Santa group.',
    fichierVersion: 'This file comes from a newer version of the app. Reload the page.',
    confirmerRemplacer: 'Replace the current group with the one in the file?',
    fichierTropGros: 'This file is too big to be a Secret Santa group.',
    repris: (participants: number, annee: string | null) =>
      `Group loaded: ${participants} participants${annee ? `, ${annee} draw kept` : ''}. Pick this year’s date.`,
    eviter: 'Not the same person as last year',
    eviterAide: (paires: number, annee: string) =>
      `${paires} pair${paires > 1 ? 's' : ''} from the ${annee} draw won’t come up again.`,
    eviterBloque:
      'It’s the ‘Not the same person as last year’ option that blocks it: untick it or add someone.',
    telecharger: 'Download this group',
    idees: 'Gift ideas (optional)',
    ideesAide:
      'An idea or a wish list link for each person. Only whoever draws them will see it, in their link.',
    ideePour: (nom: string) => `Idea for ${nom}`,
    ideeExemple: 'a book, or https://… to their list',
  },
  echecs: {
    tropPeu: 'You need at least 2 people.',
    doublon: (nom: string) => `‘${nom}’ is already on the list.`,
    sansCible: (nom: string) => `${nom} can’t give to anyone. Remove one of their exclusions.`,
    blocage: (donneurs: readonly string[], cibles: readonly string[]) =>
      `${enumerer(donneurs, 'and')} can only give to ${enumerer(cibles, 'and')}, so someone would be left out. Remove an exclusion.`,
  },
  exclusions: {
    titre: 'Exclusions',
    aide: 'So that a couple or two flatmates don’t draw each other.',
    qui: 'Who',
    quiChoix: 'Who…',
    verbe: 'doesn’t draw',
    cible: 'Person not to draw',
    cibleChoix: 'Person…',
    couple: 'Both ways (couple)',
    ajouter: 'Add exclusion',
    ligneCouple: (a: string, b: string) => `${a} and ${b} don’t draw each other`,
    ligneSimple: (a: string, b: string) => `${a} doesn’t draw ${b}`,
    retirer: (ligne: string) => `Remove: ${ligne}`,
  },
  resultats: {
    titre: 'Names drawn',
    chapo:
      'Send everyone their link: it only shows who they’re buying for. Tick ‘Sent’ once the message has gone. On a computer, ‘Copy link’ works everywhere.',
    compteur: (envoyes: number, total: number) =>
      `${envoyes} of ${total} link${total > 1 ? 's' : ''} sent`,
    repliInjoignable:
      'The short links couldn’t be created (server unreachable or busy). Here are longer links: they work the same and nothing is lost.',
    repliRefuse:
      'The server refused this draw: longer links were used instead. They work the same and nothing is lost.',
    envoye: 'Sent',
    partager: 'Share',
    mail: 'Email',
    copier: 'Copy link',
    copie: 'Link copied',
    copieImpossible: 'Couldn’t copy. Select the link:',
    memePiece: 'Everyone in the same room?',
    memePieceAide: 'No need to send links: just pass the phone around.',
    soiree: 'Party mode',
    refaire: 'Draw again',
    anProchain: 'Next year',
    garder: 'Keep this group for next year',
    garderAide:
      'Download a file to reuse next year so nobody draws the same person twice. It has no links, and the pairs are scrambled, not secret: don’t open it or pass it around.',
  },
  partage: {
    titre: 'Secret Santa',
    sujetMail: 'Your Secret Santa',
    message: (destinataire: string, url: string) =>
      `${destinataire}, your Secret Santa note is here. It says who you’re buying a present for, so open it on your own:\n${url}`,
  },
  soiree: {
    titre: 'Party mode',
    aide: 'Pass the phone around. Each person taps their name, looks without showing anyone, then hides it before passing the phone on.',
    fin: 'Everyone has seen who they’re buying for. Enjoy the party!',
    compteur: (vus: number, total: number) => `${vus} of ${total} have looked`,
    dejaVuEtiquette: (nom: string) => `${nom}, already looked`,
    question: (nom: string) => `Are you ${nom}?`,
    dejaVu: (nom: string) => `${nom} has already looked. You can look again if you’ve forgotten.`,
    oui: 'Yes, it’s me',
    non: 'No, go back',
    tuOffres: (nom: string) => `${nom}, you’re buying for…`,
    cacher: 'Got it, hide it',
    quitter: 'Leave party mode',
  },
  revelation: {
    ouverture: 'Opening the link…',
    illisibleTitre: 'This link can’t be read',
    illisible: 'It was probably cut off when it was copied. Ask the organiser to send it again.',
    injoignableTitre: 'The server isn’t answering',
    injoignable: `Your link is fine, but the server that keeps your note isn’t answering. Check your connection and try again.`,
    reessayer: 'Try again',
    expireTitre: 'This link has expired or was deleted',
    expire:
      'Notes are deleted 30 days after the event, or when the organiser deletes their group. Ask them for a new link.',
    navigateurTitre: 'This browser can’t open this link',
    navigateur: 'Open it in a recent browser (Safari, Chrome, Firefox).',
    titre: 'Your Secret Santa note is here',
    chapo: 'The names have been drawn. This note says who you’re buying a present for.',
    pourQui: (nom: string) => `This link is for ${nom}. If you’re not ${nom}, don’t open it.`,
    surLePapier: (nom: string) => `For ${nom}`,
    deplier: 'Unfold the note',
    tuOffres: 'You’re buying a present for',
    secret: 'Keep it to yourself until the big day.',
    organiser: 'Organise my own draw',
    envie: 'Their gift idea',
    voirListe: 'See their list',
  },
}
