import type { Langue } from './langue'

const N = ' '

/** Les textes du mode « chacun s'inscrit lui-même », chargés avec ses écrans (hors du paquet principal). */
export const groupeFr = {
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
    'Prénoms, idées et messages sont chiffrés dans ton navigateur avant d’être envoyés : le serveur ne garde que des données qu’il ne peut pas lire, et les efface 30 jours après l’événement. La clé de chiffrement reste dans le lien d’invitation, que le serveur ne voit jamais. Il voit quand même la date de l’événement, le nombre d’inscrits, les horaires et le graphe de qui offre à qui sous forme d’identifiants anonymes, pas les prénoms. Si tu laisses une adresse mail pour les rappels, elle est gardée en clair (le serveur doit pouvoir l’envoyer) jusqu’à l’effacement du groupe.',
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
    'Un mail te demande d’abord de confirmer ton adresse (sans confirmation sous 48 h, elle est effacée). Ensuite, un rappel par mail 7 jours et la veille de l’événement, vers 9 h heure de Paris, sans ta cible ni ton lien. Ton adresse est gardée en clair pour l’envoi, effacée après le rappel de la veille, et tu peux arrêter d’un clic.',
  mailExemple: 'prenom@exemple.fr',
  rappelsTitre: 'Rappels par mail',
  rappelsActifs:
    'Rappels activés : tu recevras un mail 7 jours avant et la veille de l’événement, vers 9 h. Il ne contient ni ta cible ni ton lien.',
  rappelsActiver: 'Activer les rappels',
  rappelsArreter: 'Ne plus recevoir de rappels',
  rappelsSansDate: 'Pas de date pour cet événement : pas de rappel par mail.',
  rappelsTropProche: 'L’événement est trop proche : il n’y aura plus de rappel par mail.',
  rappelsEnAttente:
    'Un mail de confirmation t’a été envoyé. Clique sur le lien qu’il contient pour activer les rappels : sans cela, ton adresse est effacée sous 48 h.',
  rappelsConfirmationTitre: 'Confirmer les rappels',
  rappelsConfirmationTexte: 'Tu veux recevoir les rappels par mail de ce Secret Santa ?',
  rappelsConfirmer: 'Oui, je confirme',
  rappelsConfirme: 'C’est confirmé : tu recevras les rappels 7 jours avant et la veille.',
  rappelsConfirmationInvalide:
    'Ce lien de confirmation n’est plus valable : il a plus de 48 h, ou il a déjà servi. Redonne ton adresse sur ta page.',
  rappelsDesinscription: 'Tu ne recevras plus de mails de rappel pour ce Secret Santa.',
  rappelsDesinscrit: 'Tu ne recevras plus de rappels. Ton adresse est effacée.',
  rappelsLienInvalide:
    'Ce lien n’est plus valable : tu t’es peut-être déjà désinscrit·e, ou le groupe est effacé.',
  verificationEnCours: 'Vérification anti-robot en cours…',
  verificationFaite: 'Vérification anti-robot faite.',
  verificationEchec:
    'La vérification anti-robot n’a pas pu se charger (réseau, bloqueur de contenu ?). Elle est nécessaire pour continuer.',
  verificationReessayer: 'Réessayer',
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
    sansRappel: 'Pas de rappel possible pour cet événement (pas de date, ou trop proche).',
    envoiImpossible: 'Le mail de confirmation n’a pas pu partir. Réessaie dans un instant.',
    tropDeConfirmations: 'Trop de mails de confirmation pour cette adresse : réessaie dans 24 h.',
    verificationEchouee: 'La vérification anti-robot a été refusée. Réessaie.',
    verificationIndisponible:
      'La vérification anti-robot est indisponible. Réessaie dans un instant.',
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
}

export type TextesGroupe = typeof groupeFr

export const groupeEn: TextesGroupe = {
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
    'Names, ideas and messages are encrypted in your browser before they are sent: the server only keeps data it cannot read, and deletes it 30 days after the event. The encryption key stays in the invitation link, which the server never sees. It still sees the event date, the number of sign-ups, the times and the graph of who gives to whom as anonymous identifiers, but not the names. If you leave an email address for reminders, it is kept in clear (the server has to be able to send to it) until the group is deleted.',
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
    'An email first asks you to confirm your address (without confirmation within 48 hours, it is deleted). Then one email reminder 7 days and the day before the event, around 9 am Paris time, with neither your target nor your link. Your address is kept in clear so the server can use it, deleted after the day-before reminder, and you can stop in one click.',
  mailExemple: 'name@example.com',
  rappelsTitre: 'Email reminders',
  rappelsActifs:
    'Reminders on: you’ll get an email 7 days before and the day before the event, around 9 am. It contains neither your target nor your link.',
  rappelsActiver: 'Turn reminders on',
  rappelsArreter: 'Stop receiving reminders',
  rappelsSansDate: 'No date for this event: no email reminders.',
  rappelsTropProche: 'The event is too close: there will be no more email reminders.',
  rappelsEnAttente:
    'A confirmation email was sent to you. Click the link in it to turn reminders on: without it, your address is deleted within 48 hours.',
  rappelsConfirmationTitre: 'Confirm reminders',
  rappelsConfirmationTexte: 'Do you want to get email reminders for this Secret Santa?',
  rappelsConfirmer: 'Yes, I confirm',
  rappelsConfirme: 'Confirmed: you’ll get reminders 7 days before and the day before.',
  rappelsConfirmationInvalide:
    'This confirmation link is no longer valid: it is over 48 hours old, or already used. Enter your address again on your page.',
  rappelsDesinscription: 'You will stop getting reminder emails for this Secret Santa.',
  rappelsDesinscrit: 'You won’t get any more reminders. Your address is deleted.',
  rappelsLienInvalide:
    'This link is no longer valid: you may have already unsubscribed, or the group was deleted.',
  verificationEnCours: 'Bot check in progress…',
  verificationFaite: 'Bot check done.',
  verificationEchec:
    'The bot check could not load (network, content blocker?). It is needed to continue.',
  verificationReessayer: 'Try again',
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
    sansRappel: 'No reminders possible for this event (no date, or too close).',
    envoiImpossible: 'The confirmation email could not be sent. Try again in a moment.',
    tropDeConfirmations: 'Too many confirmation emails for this address: try again in 24 hours.',
    verificationEchouee: 'The bot check was refused. Try again.',
    verificationIndisponible: 'The bot check is unavailable. Try again in a moment.',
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
}

export const groupeDe = (langue: Langue): TextesGroupe => (langue === 'en' ? groupeEn : groupeFr)
