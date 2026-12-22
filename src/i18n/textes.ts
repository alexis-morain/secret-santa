import { formaterDateEn, formaterDateFr } from './dates'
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
        'Dans les deux cas, le serveur voit la date de l’événement (pour programmer l’effacement), le nombre de participants et les horaires, jamais les prénoms ni les clés. Avec l’inscription, il voit aussi qui offre à qui sous forme d’identifiants anonymes, et garde en clair l’adresse mail de ceux qui demandent un rappel, jusqu’au rappel de la veille. Le mode soirée n’envoie rien de plus.',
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
      '. Le serveur ne garde que des données chiffrées qu’il ne peut pas lire (prénoms, idées, messages), effacées 30 jours après l’événement. Il voit la date de l’événement, le nombre d’inscrits et les horaires. Une adresse mail laissée pour les rappels y est gardée en clair jusqu’au rappel de la veille (48 h si elle n’est pas confirmée). Le ',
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
    siteAuteur: 'https://alexis.morain.fr/',
    menuProjets: 'Mes autres projets',
    projets: [
      { nom: 'Outbound et automatisation IA', adresse: 'https://alexis.morain.fr/' },
      { nom: 'Scrapers Apify', adresse: 'https://alexis.morain.fr/scrapers/' },
      { nom: 'Création de site', adresse: 'https://alexis.morain.fr/creation-site-internet/' },
      { nom: 'SaaS Radar', adresse: 'https://www.saasradar.fr/' },
      { nom: 'Malt', adresse: 'https://www.malt.fr/profile/alexismorain' },
      { nom: 'LinkedIn', adresse: 'https://www.linkedin.com/in/alexis-morain/' },
    ],
    menuAutres: 'Autres façons de tirer',
    assistant: 'Avec un assistant IA',
    bots: 'Avec Telegram ou Discord',
    menuSoutien: 'Soutenir le projet',
    soutien: 'Soutenir',
    soutienAdresse: '#soutenir',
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
    changeeBadge: 'Cible changée, à prévenir',
    tardifTitre: `Quelqu’un arrive après le tirage${N}?`,
    tardifAide:
      'Il entre dans le tirage sans refaire les autres paires : la personne que tu choisis lui cède sa cible et lui offre un cadeau. Tu ne vois jamais qui était cette cible.',
    tardifNom: 'Prénom de la personne qui arrive',
    tardifIdee: 'Son idée de cadeau (facultatif)',
    tardifCede: `Qui lui offre${N}?`,
    tardifCedeAide: 'Cette personne lui cède sa cible.',
    tardifCedeChoix: 'Choisis une personne',
    tardifBouton: 'Ajouter au tirage',
    tardifEnCours: 'Ajout en cours…',
    tardifFait: (nom: string, cede: string) =>
      `${nom} est dans le tirage. Envoie-lui son lien ci-dessus, et préviens ${cede}${N}: sa cible a changé.`,
    tardifVide: 'Écris le prénom de la personne qui arrive.',
    tardifDoublon: (nom: string) => `${nom} est déjà dans le groupe.`,
    tardifSansDonneur: 'Choisis la personne qui lui offre.',
    tardifInjoignable: 'Le serveur ne répond pas. Rien n’a changé, réessaie dans un instant.',
    tardifRefuse: 'Le serveur a refusé cet ajout. Rien n’a changé.',
    tardifComplet: 'Il n’y a plus de place pour un ajout dans ce tirage. Rien n’a changé.',
    tardifEfface:
      'Ce tirage n’est plus sur le serveur (expiré ou effacé). Rien n’a changé : refais le tirage pour tout le monde.',
    tardifChiffrement: 'L’ajout a échoué dans ce navigateur. Rien n’a changé.',
  },
  partage: {
    titre: 'Secret Santa',
    sujetMail: 'Ton Secret Santa',
    message: (destinataire: string, url: string) =>
      `${destinataire}, ton papier du Secret Santa est arrivé. Il dit à qui tu offres un cadeau, ouvre-le seul${N}:\n${url}`,
    messageChange: (destinataire: string, url: string) =>
      `${destinataire}, ta cible a changé${N}: quelqu’un a rejoint l’échange après le tirage. Rouvre ton lien pour la voir${N}:\n${url}`,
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
    changee:
      'Ta cible a changé : quelqu’un a rejoint l’échange après le tirage. Si tu avais déjà acheté, parle-en à l’organisateur.',
  },
  groupe: {
    choixAide: `«${N}Chacun s’inscrit lui-même${N}»${N}: tu partages un lien, chacun note son prénom et son idée de cadeau, et tu ne vois jamais qui tire qui.`,
    creerTitre: 'Crée ton groupe',
    creerChapo:
      'Tu décris l’échange, tu partages un lien d’invitation, chacun s’inscrit seul. Le tirage se fait quand tout le monde est là, et toi non plus tu ne vois pas les paires.',
    maxEtiquette: 'Nombre maximum d’inscrits',
    messagerie: 'Autoriser la messagerie anonyme entre un Santa et sa cible',
    creer: 'Créer le groupe',
    creation: 'Création…',
    retourAccueil: 'Retour à l’accueil',
    reprendreTitre: 'Reprendre un groupe',
    reprendreOrga: (n: string) => `Organiser le groupe ${n}`,
    reprendrePerso: (n: string) => `Ouvrir mon papier du groupe ${n}`,
    commentTitre: 'Comment ça marche',
    commentLignes: [
      'Tu partages le lien d’invitation. Chacun y écrit son prénom et son idée de cadeau.',
      'Tu lances le tirage quand tout le monde est inscrit. Toi non plus, tu ne vois pas les paires.',
      'Chacun retrouve sa cible depuis son lien personnel, et peut écrire à son Santa ou à sa cible sans se dévoiler.',
    ],
    confidentialite:
      'Prénoms, idées et messages sont chiffrés dans ton navigateur avant d’être envoyés : le serveur ne garde que des données qu’il ne peut pas lire, et les efface 30 jours après l’événement. La clé de chiffrement reste dans le lien d’invitation, que le serveur ne voit jamais. Il voit quand même la date de l’événement, le nombre d’inscrits, les horaires et le graphe de qui offre à qui sous forme d’identifiants anonymes, pas les prénoms. Si tu laisses une adresse mail pour les rappels, elle est gardée en clair (le serveur doit pouvoir l’envoyer) jusqu’au rappel de la veille, ou 48 h si tu ne la confirmes pas.',
    creerGarde:
      'Après la création, tu recevras un lien d’organisateur à garder : sans lui, personne ne peut lancer le tirage ni gérer le groupe, et il n’y a aucun moyen de le récupérer.',
    orgaLienTitre: 'Ton lien d’organisateur',
    orgaLienAide:
      'Garde-le : sans lui, personne ne peut lancer le tirage ni gérer le groupe. Aucune récupération n’est possible, le serveur ne le connaît pas.',
    orgaLienMessage: 'Mon lien d’organisateur Secret Santa, à garder :',
    persoLienMessage: 'Mon lien personnel Secret Santa, à garder :',
    orgaTitre: 'Ton groupe',
    orgaChapo:
      'Partage le lien d’invitation. Chacun s’inscrit seul, et tu lances le tirage quand tout le monde est là.',
    invitationTitre: 'Lien d’invitation',
    invitationAide:
      'Ce lien ne permet que de s’inscrire. Envoie-le à tout le monde, par les canaux habituels.',
    messageInvitation: (url: string) =>
      `Je lance un Secret Santa. Inscris ton prénom et ton idée de cadeau ici${N}:\n${url}`,
    invitationPartage: `Je lance un Secret Santa. Inscris ton prénom et ton idée de cadeau ici${N}:`,
    sujetInvitation: 'Invitation Secret Santa',
    partager: 'Partager',
    mail: 'Mail',
    copier: 'Copier le lien',
    copie: 'Lien copié',
    copieImpossible: `Copie impossible, sélectionne le lien${N}:`,
    inscritsTitre: (n: number, max: number) => `Inscrits (${n} sur ${max})`,
    aucunInscrit: 'Personne ne s’est encore inscrit.',
    toi: 'toi',
    retirerInscrit: (nom: string) => `Retirer ${nom}`,
    retirerAide: `Quelqu’un a perdu son lien personnel${N}? Retire-le, il se réinscrit avec le lien d’invitation. C’est possible seulement avant le tirage, et tu vois qui tu retires.`,
    illisible: 'prénom illisible',
    participeTitre: 'Je participe aussi',
    participeAide:
      'Tu t’inscris comme les autres, avec ton propre lien personnel. Tu ne verras que ta cible.',
    participeDistinct:
      'Ton lien personnel, celui qui te montrera ta cible, n’est pas ton lien d’organisateur : garde les deux.',
    mailEtiquette: 'Ton adresse mail pour les rappels (facultatif)',
    mailAide:
      'Un mail te demande d’abord de confirmer ton adresse (sinon elle est effacée sous 48 h). Puis un rappel 7 jours et la veille de l’événement, vers 9 h heure de Paris, sans ta cible ni ton lien. Adresse gardée en clair pour l’envoi, effacée après le rappel de la veille, désinscription d’un clic.',
    mailExemple: 'prenom@exemple.fr',
    rappelsTitre: 'Rappels par mail',
    rappelsActifs:
      'Rappels activés : un mail 7 jours avant et la veille, vers 9 h, sans ta cible ni ton lien.',
    rappelsActiver: 'Activer les rappels',
    rappelsArreter: 'Ne plus recevoir de rappels',
    rappelsSansDate: 'Pas de date pour cet événement : pas de rappel par mail.',
    rappelsTropProche: 'L’événement est trop proche : plus de rappel par mail.',
    rappelsEnAttente:
      'Un mail de confirmation t’a été envoyé. Clique sur son lien pour activer les rappels, sinon ton adresse est effacée sous 48 h.',
    verificationEnCours: 'Vérification anti-robot en cours…',
    verificationEchec:
      'La vérification anti-robot n’a pas pu se charger (réseau, bloqueur ?). Elle est nécessaire pour continuer.',
    prenomEtiquette: 'Ton prénom',
    ideeEtiquette: 'Ton idée de cadeau (facultatif)',
    ideeAide:
      'Un livre, ou le lien d’une liste. L’appli ne la montre qu’à la personne qui te tire, mais techniquement tous les inscrits au groupe, organisateur compris, pourraient la lire.',
    ideeExemple: 'un livre, ou https://… vers ta liste',
    jeMInscris: 'Je m’inscris',
    inscription: 'Inscription…',
    participes: (nom: string) => `Tu participes sous le prénom ${nom}.`,
    ouvrirMaPage: 'Ouvrir ma page',
    tirageTitre: 'Le tirage',
    tirageAide:
      'Quand tout le monde est inscrit, lance le tirage. Ensuite, plus personne ne peut s’inscrire ni se retirer.',
    tirageEnCours: 'Tirage…',
    tirageFait: 'Tirage fait',
    tirageFaitAide:
      'Chacun voit sa cible depuis son lien personnel. Toi, tu ne vois pas les paires : le serveur ne te les donne jamais.',
    tardifTitre: `Quelqu’un arrive après le tirage${N}?`,
    tardifAide: `Le lien d’invitation redevient valable pour une seule personne. Elle entre dans le tirage sans refaire les autres paires${N}: quelqu’un lui cède sa cible et lui offre un cadeau. Pour que tu ne puisses pas lire la cible d’un autre, tu ne peux pas désigner cette personne. Si cette personne a laissé une adresse confirmée, elle est prévenue par mail ; sinon, elle verra un bandeau sur sa page.`,
    tardifCede: `Qui lui cède sa cible${N}?`,
    tardifCedeAide: `«${N}Moi${N}» : tu cèdes ta propre cible. «${N}Au hasard${N}» : le serveur tire un inscrit quand la personne s’inscrit, et ne le dit à personne, toi non plus.`,
    tardifCedeChoix: 'Choisis',
    tardifCedeMoi: 'Moi (je lui cède ma cible)',
    tardifCedeHasard: 'Au hasard (personne ne saura qui)',
    tardifOuvrir: 'Ouvrir une place',
    tardifOuverte: `Une place est ouverte. Envoie le lien d’invitation à la personne qui arrive${N}: la première à s’inscrire prend la place, puis le lien se referme.`,
    tardifMessage: (lien: string) =>
      `Le tirage de notre Secret Santa est déjà fait, mais il reste une place pour toi. Inscris-toi ici${N}:\n${lien}`,
    tardifAnnuler: 'Annuler la place',
    effacerGroupe: 'Effacer ce groupe',
    confirmerEffacer: `Effacer ce groupe pour tout le monde${N}? Inscrits, tirage et messages seront supprimés du serveur.`,
    chargement: 'Chargement du groupe…',
    illisibleGroupe:
      'La clé de ce lien ne correspond pas à ce groupe. Il a sans doute été coupé en le copiant : demande-le à nouveau.',
    erreurs: {
      reseau: 'Le serveur ne répond pas. Vérifie ta connexion et réessaie.',
      complet: 'Ce groupe est complet.',
      dejaTire: 'Le tirage est déjà fait : plus personne ne peut s’inscrire ni se retirer.',
      introuvable:
        'Ce groupe n’existe plus (il est effacé 30 jours après l’événement) ou le lien est incomplet.',
      jeton:
        'Ce lien ne donne plus accès au groupe. Tu as peut-être été retiré : demande une invitation.',
      termine: 'L’événement est passé : plus de changement possible.',
      tropDeRequetes: 'Trop de demandes d’un coup. Attends une minute et réessaie.',
      mailDejaUtilise: 'Cette adresse est déjà utilisée par un autre inscrit de ce groupe.',
      sansRappel: 'Pas de rappel possible (pas de date, ou événement trop proche).',
      envoiImpossible: 'Le mail de confirmation n’a pas pu partir. Réessaie.',
      tropDeConfirmations: 'Trop de confirmations pour cette adresse : réessaie dans 24 h.',
      verification: 'La vérification anti-robot a échoué. Réessaie.',
      interne: 'Le serveur a rencontré un problème. Réessaie dans un instant.',
      tirageImpossible:
        'Le tirage est impossible avec ces exclusions : retires-en une, ou attends d’autres inscrits.',
      tropPeu: 'Il faut au moins 2 inscrits pour tirer.',
      requeteInvalide: 'Le serveur a refusé cette demande : vérifie l’adresse saisie.',
      navigateur:
        'Ce navigateur ne sait pas chiffrer. Ouvre la page dans un navigateur récent (Safari, Chrome, Firefox).',
    },
    invitTitre: 'On t’invite à un Secret Santa',
    invitDejaTire: `Le tirage est déjà fait, on ne peut plus s’inscrire. Demande à l’organisateur${N}: il peut créer un nouveau groupe avec toi.`,
    invitComplet: `Ce groupe est complet, on ne peut plus s’inscrire. Demande à l’organisateur${N}: il peut créer un nouveau groupe avec toi.`,
    invitVerification: 'Vérification de l’invitation…',
    invitTardif:
      'Le tirage est déjà fait, mais l’organisateur t’a gardé une place. Tu entres dans le tirage sans changer les autres paires : ta cible t’attendra sur ta page.',
    invitChapo:
      'Écris ton prénom et, si tu veux, une idée de cadeau. Tu recevras ton lien personnel : garde-le, c’est lui qui te montrera ta cible après le tirage.',
    persoTitre: 'Ton Secret Santa',
    persoAttente:
      'Le tirage n’est pas encore fait. Reviens avec ce lien plus tard : ta cible s’affichera ici.',
    persoInscrits: (n: number) => `${n} inscrit${n > 1 ? 's' : ''} pour l’instant`,
    lienPersoTitre: 'Ton lien personnel',
    lienPersoAide: `Garde-le : il te ramène sur ta page, depuis ce navigateur ou un autre. Ne le partage pas, il donne accès à ta cible. Perdu${N}? L’organisateur te retire (il voit qui) et tu te réinscris, avant le tirage seulement.`,
    enregistrer: 'Enregistrer mon idée',
    ideeEnregistree: 'Idée enregistrée',
    seDesinscrire: 'Me désinscrire',
    confirmerDesinscrire: `Te désinscrire${N}? Ton lien personnel ne servira plus.`,
    retourOrga: 'Retour à l’organisation du groupe',
    msgTitre: 'Messagerie anonyme',
    msgAide:
      'Écris à ta cible sans te dévoiler, ou réponds à ton Santa. Les messages sont chiffrés de bout en bout : le serveur ne les lit pas.',
    filDonne: 'À ma cible',
    filRecu: 'De mon Santa',
    nouveaux: (n: number) => (n > 1 ? `${n} nouveaux messages` : '1 nouveau message'),
    msgVide: 'Aucun message pour l’instant.',
    moi: 'Moi',
    santa: 'Ton Santa',
    cible: 'Ta cible',
    messageEtiquette: 'Ton message',
    envoyer: 'Envoyer',
    santaPasEcrit: 'Ton Santa n’a pas encore écrit. Tu pourras répondre dès son premier message.',
    filIllisible:
      'Tu as écrit à ta cible depuis un autre navigateur : la clé de ce fil n’existe que là-bas, il ne peut donc pas s’afficher ici. Ouvre ta page dans le navigateur où tu as écrit.',
    messagerieCoupee: 'L’organisateur a désactivé la messagerie.',
  },
}

export type Textes = typeof fr

export const en: Textes = {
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
        'Either way, the server sees the event date (to schedule the deletion), the number of participants and the times, never the names or the keys. With sign-ups it also sees who gives to whom as anonymous identifiers, and keeps in clear the email address of those who ask for a reminder, until the day-before reminder. Party mode sends nothing more.',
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
      '. The server only keeps encrypted data it cannot read (names, ideas, messages), deleted 30 days after the event. It sees the event date, the number of sign-ups and the times. An email address left for reminders is kept there in clear until the day-before reminder (48 hours if unconfirmed). The ',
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
    siteAuteur: 'https://alexis.morain.fr/en/',
    menuProjets: 'My other work',
    projets: [
      { nom: 'Outbound and AI automation', adresse: 'https://alexis.morain.fr/en/' },
      { nom: 'Apify scrapers', adresse: 'https://alexis.morain.fr/en/scrapers/' },
      // Pas de version anglaise de cette page sur le site vitrine.
      {
        nom: 'Website creation (in French)',
        adresse: 'https://alexis.morain.fr/creation-site-internet/',
      },
      { nom: 'SaaS Radar', adresse: 'https://www.saasradar.fr/en' },
      { nom: 'Malt', adresse: 'https://www.malt.fr/profile/alexismorain' },
      { nom: 'LinkedIn', adresse: 'https://www.linkedin.com/in/alexis-morain/' },
    ],
    menuAutres: 'Other ways to draw',
    assistant: 'With an AI assistant',
    bots: 'With Telegram or Discord',
    menuSoutien: 'Support the project',
    soutien: 'Support',
    soutienAdresse: '#support',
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
    changeeBadge: 'Name changed, let them know',
    tardifTitre: 'Someone joins after the draw?',
    tardifAide:
      'They join without redrawing everyone else: the person you pick hands over their name and buys for the newcomer. You never see who that name was.',
    tardifNom: 'First name of the newcomer',
    tardifIdee: 'Their gift idea (optional)',
    tardifCede: 'Who buys for them?',
    tardifCedeAide: 'This person hands over the name they drew.',
    tardifCedeChoix: 'Pick a person',
    tardifBouton: 'Add to the draw',
    tardifEnCours: 'Adding…',
    tardifFait: (nom: string, cede: string) =>
      `${nom} is in the draw. Send them their link above, and let ${cede} know: their name has changed.`,
    tardifVide: 'Type the first name of the newcomer.',
    tardifDoublon: (nom: string) => `${nom} is already in the group.`,
    tardifSansDonneur: 'Pick who buys for them.',
    tardifInjoignable: 'The server isn’t answering. Nothing has changed, try again in a moment.',
    tardifRefuse: 'The server refused this addition. Nothing has changed.',
    tardifComplet: 'There’s no room left to add anyone to this draw. Nothing has changed.',
    tardifEfface:
      'This draw is no longer on the server (expired or deleted). Nothing has changed: draw again for everyone.',
    tardifChiffrement: 'The addition failed in this browser. Nothing has changed.',
  },
  partage: {
    titre: 'Secret Santa',
    sujetMail: 'Your Secret Santa',
    message: (destinataire: string, url: string) =>
      `${destinataire}, your Secret Santa note is here. It says who you’re buying a present for, so open it on your own:\n${url}`,
    messageChange: (destinataire: string, url: string) =>
      `${destinataire}, your name has changed: someone joined the exchange after the draw. Open your link again to see it:\n${url}`,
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
    changee:
      'Your name has changed: someone joined the exchange after the draw. If you’d already bought something, talk to the organiser.',
  },
  groupe: {
    choixAide: `“Everyone signs up” means you share a link, each person adds their name and a gift idea, and you never see who draws whom.`,
    creerTitre: 'Create your group',
    creerChapo:
      'You describe the exchange and share an invitation link, and everyone signs up on their own. The draw happens once everyone is in, and you don’t see the pairs either.',
    maxEtiquette: 'Maximum number of sign-ups',
    messagerie: 'Allow anonymous messages between a Santa and their target',
    creer: 'Create the group',
    creation: 'Creating…',
    retourAccueil: 'Back to the home page',
    reprendreTitre: 'Pick up a group',
    reprendreOrga: (n: string) => `Organise group ${n}`,
    reprendrePerso: (n: string) => `Open my note for group ${n}`,
    commentTitre: 'How it works',
    commentLignes: [
      'You share the invitation link. Everyone writes their name and a gift idea there.',
      'You run the draw once everyone has signed up. You don’t see the pairs either.',
      'Everyone finds their target from their personal link, and can write to their Santa or their target without giving themselves away.',
    ],
    confidentialite:
      'Names, ideas and messages are encrypted in your browser before they are sent: the server only keeps data it cannot read, and deletes it 30 days after the event. The encryption key stays in the invitation link, which the server never sees. It still sees the event date, the number of sign-ups, the times and the graph of who gives to whom as anonymous identifiers, but not the names. If you leave an email address for reminders, it is kept in clear (the server has to be able to send to it) until the day-before reminder, or 48 hours if you do not confirm it.',
    creerGarde:
      'After creating the group you’ll get an organiser link to keep: without it, nobody can run the draw or manage the group, and there is no way to recover it.',
    orgaLienTitre: 'Your organiser link',
    orgaLienAide:
      'Keep it: without it, nobody can run the draw or manage the group. It can’t be recovered, the server doesn’t know it.',
    orgaLienMessage: 'My Secret Santa organiser link, to keep:',
    persoLienMessage: 'My personal Secret Santa link, to keep:',
    orgaTitre: 'Your group',
    orgaChapo:
      'Share the invitation link. Everyone signs up on their own, and you run the draw once everyone is in.',
    invitationTitre: 'Invitation link',
    invitationAide: 'This link only lets people sign up. Send it to everyone, the usual way.',
    messageInvitation: (url: string) =>
      `I’m organising a Secret Santa. Add your name and a gift idea here:\n${url}`,
    invitationPartage: 'I’m organising a Secret Santa. Add your name and a gift idea here:',
    sujetInvitation: 'Secret Santa invitation',
    partager: 'Share',
    mail: 'Email',
    copier: 'Copy the link',
    copie: 'Link copied',
    copieImpossible: 'Copying failed, select the link:',
    inscritsTitre: (n: number, max: number) => `Signed up (${n} of ${max})`,
    aucunInscrit: 'Nobody has signed up yet.',
    toi: 'you',
    retirerInscrit: (nom: string) => `Remove ${nom}`,
    retirerAide:
      'Someone lost their personal link? Remove them and they sign up again with the invitation link. This only works before the draw, and you can see who you remove.',
    illisible: 'unreadable name',
    participeTitre: 'I’m taking part too',
    participeAide:
      'You sign up like everyone else, with your own personal link. You only see your target.',
    participeDistinct:
      'Your personal link, the one that will show you your target, is not your organiser link: keep both.',
    mailEtiquette: 'Your email address for reminders (optional)',
    mailAide:
      'An email first asks you to confirm your address (otherwise it is deleted within 48 hours). Then a reminder 7 days and the day before the event, around 9 am Paris time, with neither your target nor your link. Address kept in clear for sending, deleted after the day-before reminder, one-click unsubscribe.',
    mailExemple: 'name@example.com',
    rappelsTitre: 'Email reminders',
    rappelsActifs:
      'Reminders on: an email 7 days before and the day before, around 9 am, with neither your target nor your link.',
    rappelsActiver: 'Turn reminders on',
    rappelsArreter: 'Stop receiving reminders',
    rappelsSansDate: 'No date for this event: no email reminders.',
    rappelsTropProche: 'The event is too close: no more email reminders.',
    rappelsEnAttente:
      'A confirmation email was sent. Click its link to turn reminders on, or your address is deleted within 48 hours.',
    verificationEnCours: 'Bot check in progress…',
    verificationEchec:
      'The bot check could not load (network, blocker?). It is needed to continue.',
    prenomEtiquette: 'Your name',
    ideeEtiquette: 'Your gift idea (optional)',
    ideeAide:
      'A book, or a link to a list. The app only shows it to the person who draws you, but technically everyone in the group, the organiser included, could read it.',
    ideeExemple: 'a book, or https://… to your list',
    jeMInscris: 'Sign me up',
    inscription: 'Signing up…',
    participes: (nom: string) => `You’re taking part as ${nom}.`,
    ouvrirMaPage: 'Open my page',
    tirageTitre: 'The draw',
    tirageAide:
      'Once everyone has signed up, run the draw. After that, nobody can sign up or be removed.',
    tirageEnCours: 'Drawing…',
    tirageFait: 'Draw done',
    tirageFaitAide:
      'Everyone sees their target from their personal link. You don’t see the pairs: the server never gives them to you.',
    tardifTitre: 'Someone joins after the draw?',
    tardifAide:
      'The invitation link works again for one person only. They join the draw without redrawing the other pairs: someone hands over their name and buys for the newcomer. So that you can’t read someone else’s name, you can’t pick who. If that person left a confirmed email address, they are told by email; otherwise they will see a banner on their page.',
    tardifCede: 'Who hands over their name?',
    tardifCedeAide:
      '“Me”: you hand over your own name. “At random”: the server picks a participant when the newcomer signs up, and tells no one, you included.',
    tardifCedeChoix: 'Choose',
    tardifCedeMoi: 'Me (I hand over my name)',
    tardifCedeHasard: 'At random (nobody will know who)',
    tardifOuvrir: 'Open a spot',
    tardifOuverte:
      'A spot is open. Send the invitation link to the newcomer: the first person to sign up takes the spot, then the link closes again.',
    tardifMessage: (lien: string) =>
      `The draw for our Secret Santa is already done, but there is a spot left for you. Sign up here:\n${lien}`,
    tardifAnnuler: 'Cancel the spot',
    effacerGroupe: 'Delete this group',
    confirmerEffacer:
      'Delete this group for everyone? Sign-ups, the draw and messages will be removed from the server.',
    chargement: 'Loading the group…',
    illisibleGroupe:
      'The key in this link doesn’t match this group. It was probably cut off when copied: ask for it again.',
    erreurs: {
      reseau: 'The server isn’t answering. Check your connection and try again.',
      complet: 'This group is full.',
      dejaTire: 'The draw is already done: nobody can sign up or be removed any more.',
      introuvable:
        'This group no longer exists (it is deleted 30 days after the event) or the link is incomplete.',
      jeton:
        'This link no longer gives access to the group. You may have been removed: ask for a new invitation.',
      termine: 'The event is over: nothing can change any more.',
      tropDeRequetes: 'Too many requests at once. Wait a minute and try again.',
      mailDejaUtilise: 'This address is already used by another member of this group.',
      sansRappel: 'No reminders possible (no date, or event too close).',
      envoiImpossible: 'The confirmation email could not be sent. Try again.',
      tropDeConfirmations: 'Too many confirmations for this address: try again in 24 hours.',
      verification: 'The bot check failed. Try again.',
      interne: 'The server ran into a problem. Try again in a moment.',
      tirageImpossible:
        'The draw is impossible with these exclusions: remove one, or wait for more people.',
      tropPeu: 'At least 2 people must sign up before the draw.',
      requeteInvalide: 'The server refused this request: check the address you entered.',
      navigateur:
        'This browser can’t encrypt. Open the page in a recent browser (Safari, Chrome, Firefox).',
    },
    invitTitre: 'You’re invited to a Secret Santa',
    invitDejaTire:
      'The draw is already done, nobody can sign up any more. Ask the organiser: they can create a new group with you.',
    invitComplet:
      'This group is full, nobody can sign up any more. Ask the organiser: they can create a new group with you.',
    invitVerification: 'Checking the invitation…',
    invitTardif:
      'The draw is already done, but the organiser kept a spot for you. You join the draw without changing the other pairs: your name will be waiting on your page.',
    invitChapo:
      'Write your name and, if you like, a gift idea. You’ll get your personal link: keep it, it’s what shows you your target after the draw.',
    persoTitre: 'Your Secret Santa',
    persoAttente:
      'The draw hasn’t happened yet. Come back with this link later: your target will show up here.',
    persoInscrits: (n: number) => `${n} signed up so far`,
    lienPersoTitre: 'Your personal link',
    lienPersoAide:
      'Keep it: it brings you back to your page, from this browser or another. Don’t share it, it gives access to your target. Lost it? The organiser removes you (they see who) and you sign up again, before the draw only.',
    enregistrer: 'Save my idea',
    ideeEnregistree: 'Idea saved',
    seDesinscrire: 'Leave the group',
    confirmerDesinscrire: 'Leave the group? Your personal link will stop working.',
    retourOrga: 'Back to organising the group',
    msgTitre: 'Anonymous messages',
    msgAide:
      'Write to your target without giving yourself away, or answer your Santa. Messages are end-to-end encrypted: the server can’t read them.',
    filDonne: 'To my target',
    filRecu: 'From my Santa',
    nouveaux: (n: number) => (n > 1 ? `${n} new messages` : '1 new message'),
    msgVide: 'No messages yet.',
    moi: 'Me',
    santa: 'Your Santa',
    cible: 'Your target',
    messageEtiquette: 'Your message',
    envoyer: 'Send',
    santaPasEcrit: 'Your Santa hasn’t written yet. You’ll be able to answer once they do.',
    filIllisible:
      'You wrote to your target from another browser: the key to this thread only exists there, so it can’t be shown here. Open your page in the browser where you wrote.',
    messagerieCoupee: 'The organiser turned messages off.',
  },
}
