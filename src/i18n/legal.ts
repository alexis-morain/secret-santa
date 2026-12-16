/**
 * Mentions légales et confidentialité. Un bloc est un paragraphe, ou une liste s'il est un tableau.
 * Les liens s'écrivent [texte](adresse), l'adresse pouvant être une ancre (#confidentialite).
 * Chaque affirmation est vérifiée dans le code ou docs/protocole.md : les changer sans les relire est une faute.
 */
export type Bloc = string | readonly string[]

export interface SectionLegale {
  titre: string
  blocs: readonly Bloc[]
}

export interface PageLegaleTextes {
  titre: string
  maj?: string
  sections: readonly SectionLegale[]
}

export interface Legal {
  retour: string
  mentions: PageLegaleTextes
  confidentialite: PageLegaleTextes
}

const N = ' '

/** Espaces insécables du français : avant « : ; ? ! » et après « « ». */
const typographie = (texte: string) =>
  texte.replace(/ ([:;?!»])/g, `${N}$1`).replace(/« /g, `«${N}`)

const typer = (page: PageLegaleTextes): PageLegaleTextes => ({
  ...page,
  ...(page.maj && { maj: typographie(page.maj) }),
  sections: page.sections.map((s) => ({
    titre: typographie(s.titre),
    blocs: s.blocs.map((b) => (typeof b === 'string' ? typographie(b) : b.map(typographie))),
  })),
})

export const legalFr: Legal = {
  retour: '← Retour à l’accueil',
  mentions: typer({
    titre: 'Mentions légales',
    sections: [
      {
        titre: 'Éditeur',
        blocs: [
          'Secret Santa est édité par Alexis Morain, entrepreneur individuel, SIRET 878 037 886 00040, établissement à Fondettes (Indre-et-Loire).',
          'Directeur de la publication : Alexis Morain.',
          'Contact : [alexis@morain.fr](mailto:alexis@morain.fr).',
        ],
      },
      {
        titre: 'Hébergeur',
        blocs: [
          'Cloudflare, Inc., 101 Townsend St, San Francisco, CA 94107, États-Unis. Téléphone : +1 888 993 5273. Site : [cloudflare.com](https://www.cloudflare.com/).',
        ],
      },
      {
        titre: 'Code source',
        blocs: [
          'Le code est ouvert, sous licence MIT. Il est sur [GitHub](https://github.com/alexis-morain/secret-santa).',
        ],
      },
      {
        titre: 'Images',
        blocs: [
          'Les images sont des cartes et photographies anciennes du domaine public. Leurs références sont dans les crédits, en bas de cette page.',
        ],
      },
      {
        titre: 'Données personnelles',
        blocs: [
          'Ce que Secret Santa garde, et comment faire valoir tes droits, est expliqué sur la page [Confidentialité](#confidentialite).',
        ],
      },
    ],
  }),
  confidentialite: typer({
    titre: 'Confidentialité',
    maj: 'Mise à jour le 16 décembre 2026.',
    sections: [
      {
        titre: 'En bref',
        blocs: [
          'Secret Santa n’utilise aucun cookie, aucune mesure d’audience de notre part et aucun script tiers.',
          'Ton groupe et ton tirage restent dans ton navigateur, dans le stockage local de l’appareil. Le choix de la langue y est aussi gardé. « Effacer ce groupe » supprime le groupe et le tirage.',
          'Ce stockage local est strictement nécessaire au service que tu demandes : il ne demande pas ton accord (article 82 de la loi Informatique et Libertés).',
          'Seuls les liens courts et le mode « chacun s’inscrit lui-même » passent par un serveur : voir plus bas.',
        ],
      },
      {
        titre: 'Liens courts',
        blocs: [
          'Quand tu lances un tirage, chaque mission est chiffrée dans ton navigateur, avec une clé neuve par lien. Les textes sont remplis à taille fixe et publiés dans un ordre mélangé : leur taille et leur rang ne disent rien des prénoms. Le serveur garde ces textes chiffrés. La clé reste dans la partie du lien après le #, que le navigateur n’envoie jamais.',
          'Avec le site, le serveur ne reçoit jamais les prénoms, les clés ni les paires (le MCP et les bots font exception, voir plus bas). Il voit le nombre de liens, l’heure de création et la date d’effacement.',
          'Le tirage est effacé 30 jours après le jour de l’événement, ou 90 jours après sa création si tu n’as pas mis de date. Refaire le tirage ou « Effacer ce groupe » l’efface tout de suite, ou à la date prévue si le serveur ne répond pas.',
          'Si le serveur ne répond pas, l’appli te donne des liens longs à la place.',
        ],
      },
      {
        titre: 'Mode « chacun s’inscrit lui-même »',
        blocs: [
          'Dans ce mode, chacun s’inscrit depuis un lien d’invitation. Les prénoms, les idées de cadeau, les infos de l’événement et les messages sont chiffrés dans ton navigateur, avec une clé qui reste dans le lien d’invitation, après le #, que le navigateur n’envoie jamais. Le serveur garde ces textes chiffrés.',
          'Le serveur voit en clair la date de l’événement (pour programmer l’effacement), le nombre d’inscrits, les horaires, des identifiants anonymes et qui offre à qui sous la forme de ces identifiants, jamais les prénoms. Des jetons d’accès, il ne garde que l’empreinte (SHA-256).',
          'Le groupe est effacé 30 jours après le jour de l’événement, ou 90 jours après sa création si l’organisateur n’a pas mis de date. L’organisateur peut l’effacer tout de suite, et un inscrit peut se désinscrire tant que le tirage n’est pas fait.',
          'Ton navigateur garde les liens et les clés de tes groupes dans le stockage local, jusqu’à la date d’effacement du groupe, ou jusqu’à ce que le serveur ne te reconnaisse plus. L’organisateur n’a aucun moyen de récupérer son lien d’organisateur s’il le perd.',
        ],
      },
      {
        titre: 'Rappels par mail',
        blocs: [
          'Si tu laisses une adresse mail (c’est facultatif, et c’est toi seul qui la saisis), un mail de confirmation part d’abord à cette adresse, avec un seul lien. Tant que tu ne confirmes pas, aucun rappel n’est envoyé, et l’adresse est effacée au bout de 48 h. Une fois confirmée, tu reçois un mail 7 jours avant l’événement et la veille, vers 9 h, heure de Paris. L’adresse est gardée en clair sur le serveur, parce qu’il doit pouvoir l’utiliser : elle ne sert qu’à ces envois. Une adresse ne peut servir qu’une fois par groupe, et le serveur limite à 3 le nombre de mails de confirmation par adresse et par 24 h, en ne gardant pour cela qu’une empreinte salée de l’adresse (SHA-256), jamais l’adresse elle-même.',
          'Le mail ne contient ni prénom, ni cible, ni lien personnel. Il donne la date de l’événement et un lien pour te désinscrire en un clic.',
          'L’adresse est effacée juste après le dernier rappel (celui de la veille), quand tu te désinscris, quand l’organisateur te retire ou supprime la date de l’événement, ou en tout cas avec le groupe.',
        ],
      },
      {
        titre: 'Bots Telegram et Discord',
        blocs: [
          'Si tu lances ou rejoins un Secret Santa par le bot Telegram ou Discord, la protection est différente de celle du site : un bot est un serveur, il lit en clair les prénoms (ceux de ton profil Telegram ou Discord) et garde en clair les identifiants, le budget, la date et qui offre à qui, pour pouvoir renvoyer un message privé. Rien n’est chiffré avec une clé que seuls les participants détiendraient.',
          'Tout est effacé 30 jours après le jour de l’événement, ou 60 jours après la création quand il n’y a pas de date. Les journaux de l’appli ne contiennent ni prénom ni paire, et rien n’est transmis à personne d’autre que Telegram ou Discord, qui acheminent les messages.',
          'Telegram et Discord sont des services tiers, avec leurs propres règles : ils voient les messages du groupe et les messages privés du bot, et peuvent traiter des données hors de l’Union européenne. Consulte leurs politiques de confidentialité. Le bot ne tire que si tu le demandes : ce traitement répond au service que tu demandes (RGPD, article 6.1.b). Pour l’effacement ou l’accès, écris à l’adresse de contact.',
        ],
      },
      {
        titre: 'Assistants IA (MCP)',
        blocs: [
          'Le site propose aussi un serveur MCP public, pour faire un tirage depuis un assistant IA (Claude, ChatGPT, Claude Code…). Là aussi, la protection diffère de celle du site : il n’y a pas de navigateur pour chiffrer, donc le serveur reçoit en clair les prénoms, les exclusions, le lieu, le budget, les notes et les idées de cadeau, le temps de l’appel. Il tire, chiffre chaque mission avec une clé neuve, publie seulement les textes chiffrés (comme le fait le site pour les liens courts), renvoie les liens, puis oublie le reste. Aucun prénom n’est écrit sur le serveur ni dans les journaux, et les paires ne sont rendues que si l’assistant les demande. Pour ajouter quelqu’un après le tirage, l’assistant renvoie les liens du tirage : le serveur les déchiffre le temps de l’appel, change la mission de la personne qui cède sa cible, chiffre celle du nouveau et oublie le reste.',
          'L’assistant que tu utilises et son fournisseur voient en revanche les prénoms et les liens, donc peuvent ouvrir les liens : c’est le même niveau de confiance que l’organisateur qui prépare les liens à la main. Leurs règles sont les leurs ; consulte leur politique de confidentialité. Pour que personne ne voie les paires, pas même l’assistant, demande-lui plutôt un groupe « chacun s’inscrit » : il le crée sans aucun prénom. Le tirage est effacé 30 jours après la fin de l’événement, ou 90 jours après sa création sans date, ou tout de suite sur demande (outil de suppression). La limitation du débit repose sur l’adresse IP de l’appelant, sans la garder. Comment brancher un assistant : [Avec un assistant IA](#assistant-ia).',
        ],
      },
      {
        titre: 'Mode soirée et liens longs de repli',
        blocs: [
          'Le mode soirée n’ajoute aucun envoi : le téléphone passe de main en main. Mais le tirage chiffré est publié sur le serveur dès qu’il est fait, même si tu n’utilises ensuite que le mode soirée.',
          'Les liens longs de repli (ceux qui commencent par #1.) n’envoient rien non plus : le texte chiffré est dans le lien lui-même, et seul ce lien l’ouvre.',
        ],
      },
      {
        titre: 'Vérification anti-robots',
        blocs: [
          'Quand tu crées un groupe, t’inscris, ajoutes une adresse mail ou publies un tirage en lien court, l’appli demande à Cloudflare Turnstile de vérifier que tu n’es pas un robot. Le script de Turnstile n’est chargé qu’à ce moment-là, jamais sur l’accueil ni quand tu ouvres un lien. Si Turnstile ne se charge pas, un tirage retombe sur les liens longs et rien n’est perdu.',
          'D’après l’addendum de confidentialité de Turnstile, Cloudflare traite alors des signaux techniques : ton adresse IP, l’empreinte TLS, l’en-tête User-Agent, la clé du site et son origine. Ils servent seulement à détecter et bloquer les robots, jamais à te suivre ni à de la publicité, et aucun cookie publicitaire n’est posé. Le serveur de l’appli envoie ton adresse IP et le jeton de vérification à Cloudflare pour le valider, sans la garder. Détails dans l’[addendum de confidentialité de Turnstile](https://www.cloudflare.com/turnstile-privacy-policy).',
        ],
      },
      {
        titre: 'Adresses IP et journaux',
        blocs: [
          'L’appli ne garde pas ton adresse IP. Elle sert de clé à un compteur temporaire chez Cloudflare pour limiter le débit.',
          'Cloudflare tient aussi des journaux techniques du service (Workers Logs). Ils contiennent la date, la méthode, le code de réponse et le chemin demandé (l’identifiant du tirage et le rang du lien, ou l’identifiant du groupe et de l’inscrit), des informations que Cloudflare associe à la requête (request.cf, par exemple le pays, la ville approximative et le réseau), plus les en-têtes de la requête, qui peuvent inclure ton adresse IP. Ils ne contiennent jamais la clé, qui reste après le # et n’est pas envoyée, ni le contenu des requêtes. Cloudflare les garde 7 jours au plus.',
        ],
      },
      {
        titre: 'Destinataires',
        blocs: [
          'Cloudflare, Inc. héberge l’appli, garde les textes chiffrés sur son serveur et tient les journaux décrits plus haut. Resend envoie les mails de confirmation et de rappel, seulement si tu as laissé une adresse : il voit cette adresse, l’heure et le texte du mail, et garde des traces d’envoi selon sa propre politique. L’éditeur ne transmet de données à personne d’autre.',
        ],
      },
      {
        titre: 'Base légale',
        blocs: [
          'Garder les liens courts et les groupes répond au service que tu demandes (RGPD, article 6.1.b) : sans cela, ni lien court ni inscription. Les rappels par mail reposent sur ton consentement (article 6.1.a) : tu les demandes en laissant ton adresse, et tu peux les arrêter à tout moment, d’un clic. La limitation du débit et la vérification anti-robots reposent sur l’intérêt légitime de protéger le service contre les abus (article 6.1.f).',
        ],
      },
      {
        titre: 'Hors de l’Union européenne',
        blocs: [
          'Cloudflare est une société américaine : les données peuvent être traitées hors de l’Union européenne. Les transferts reposent sur le Data Privacy Framework UE-États-Unis, auquel Cloudflare adhère, et à défaut sur les clauses contractuelles types. Détails dans la [politique de confidentialité de Cloudflare](https://www.cloudflare.com/privacypolicy/). Resend, qui envoie les mails de confirmation et de rappel, est une société américaine et stocke ses données aux États-Unis : les transferts reposent sur les clauses contractuelles types de l’UE, intégrées à son accord de sous-traitance, et sur le Data Privacy Framework UE-États-Unis auquel Resend adhère. Les traces d’envoi sont conservées 30 jours. Détails dans sa [politique de confidentialité](https://resend.com/legal/privacy-policy).',
        ],
      },
      {
        titre: 'Tes droits',
        blocs: [
          'Tu peux demander l’accès à tes données, leur rectification, leur effacement ou la limitation de leur traitement. Le responsable est Alexis Morain : écris à [alexis@morain.fr](mailto:alexis@morain.fr).',
          'Le droit de t’opposer vaut pour la limitation du débit (article 6.1.f). Pour le service lui-même (article 6.1.b), il n’y a pas de droit d’opposition, mais tout peut être effacé : l’organisateur le fait avec « Effacer ce groupe », et l’effacement est de toute façon automatique.',
          'Une limite : les textes chiffrés ne permettent d’identifier personne. L’éditeur n’a ni les clés ni les prénoms, et rien ne relie un texte à une personne. Il ne peut donc pas retrouver « tes » données dedans.',
          'Tu peux aussi déposer une réclamation auprès de la [CNIL](https://www.cnil.fr/fr/plaintes).',
        ],
      },
    ],
  }),
}

export const legalEn: Legal = {
  retour: '← Back to the home page',
  mentions: {
    titre: 'Legal notice',
    sections: [
      {
        titre: 'Publisher',
        blocs: [
          'Secret Santa is published by Alexis Morain, sole trader (entrepreneur individuel), SIRET 878 037 886 00040, based in Fondettes (Indre-et-Loire), France.',
          'Editorial director: Alexis Morain.',
          'Contact: [alexis@morain.fr](mailto:alexis@morain.fr).',
        ],
      },
      {
        titre: 'Host',
        blocs: [
          'Cloudflare, Inc., 101 Townsend St, San Francisco, CA 94107, United States. Telephone: +1 888 993 5273. Website: [cloudflare.com](https://www.cloudflare.com/).',
        ],
      },
      {
        titre: 'Source code',
        blocs: [
          'The code is open, under the MIT licence. It is on [GitHub](https://github.com/alexis-morain/secret-santa).',
        ],
      },
      {
        titre: 'Pictures',
        blocs: [
          'The pictures are old cards and photographs from the public domain. Their references are in the credits at the bottom of this page.',
        ],
      },
      {
        titre: 'Personal data',
        blocs: [
          'What Secret Santa keeps, and how to exercise your rights, is explained on the [Privacy](#confidentialite) page.',
        ],
      },
    ],
  },
  confidentialite: {
    titre: 'Privacy',
    maj: 'Updated 16 December 2026.',
    sections: [
      {
        titre: 'In short',
        blocs: [
          'Secret Santa uses no cookies, no analytics of our own and no third-party scripts.',
          'Your group and your draw stay in your browser, in the device’s local storage. Your choice of language is kept there too. ‘Delete this group’ removes the group and the draw.',
          'This local storage is strictly necessary for the service you ask for, so it doesn’t need your consent (article 82 of the French Data Protection Act).',
          'Only short links and the ‘everyone signs up themselves’ mode go through a server: see below.',
        ],
      },
      {
        titre: 'Short links',
        blocs: [
          'When you draw names, each assignment is encrypted in your browser, with a new key for each link. The texts are padded to a fixed size and published in a shuffled order, so their size and position say nothing about the names. The server keeps these encrypted texts. The key stays in the part of the link after the #, which the browser never sends.',
          'With the website, the server never receives the names, the keys or the pairs (the MCP and the bots are the exceptions, see below). It can see the number of links, the time they were created and the date they will be deleted.',
          'The draw is deleted 30 days after the day of the event, or 90 days after it was created if you set no date. Drawing again or ‘Delete this group’ deletes it straight away, or on the scheduled date if the server doesn’t answer.',
          'If the server doesn’t answer, the app gives you long links instead.',
        ],
      },
      {
        titre: 'The ‘everyone signs up themselves’ mode',
        blocs: [
          'In this mode, everyone signs up from an invitation link. Names, gift ideas, event details and messages are encrypted in your browser, with a key that stays in the invitation link, after the #, which the browser never sends. The server keeps these encrypted texts.',
          'The server sees in clear the event date (to schedule deletion), the number of sign-ups, the times, anonymous identifiers and who gives to whom in the form of those identifiers, never the names. Of the access tokens it only keeps the fingerprint (SHA-256).',
          'The group is deleted 30 days after the day of the event, or 90 days after it was created if the organiser set no date. The organiser can delete it straight away, and someone who signed up can leave until the draw is done.',
          'Your browser keeps the links and keys of your groups in local storage, until the group’s deletion date or until the server no longer recognises you. The organiser has no way to recover their organiser link if they lose it.',
        ],
      },
      {
        titre: 'Email reminders',
        blocs: [
          'If you leave an email address (it is optional, and only you enter it), a confirmation email is sent to it first, with a single link. Until you confirm, no reminder is sent, and the address is deleted after 48 hours. Once confirmed, you get an email 7 days before the event and the day before, around 9 am Paris time. The address is kept in clear on the server, because it has to be able to use it: it is only used for these emails. An address can only be used once per group, and the server limits confirmation emails to 3 per address per 24 hours, keeping only a salted fingerprint of the address (SHA-256) for that, never the address itself.',
          'The email contains no name, no target and no personal link. It gives the event date and a link to unsubscribe in one click.',
          'The address is deleted right after the last reminder (the one the day before), when you unsubscribe, when the organiser removes you or removes the event date, or in any case with the group.',
        ],
      },
      {
        titre: 'Telegram and Discord bots',
        blocs: [
          'If you start or join a Secret Santa through the Telegram or Discord bot, the protection differs from the website: a bot is a server, it reads first names in clear (those of your Telegram or Discord profile) and keeps in clear the identifiers, the budget, the date and who gives to whom, so it can resend a private message. Nothing is encrypted with a key that only participants would hold.',
          'Everything is deleted 30 days after the day of the event, or 60 days after creation when there is no date. The app’s logs contain no first name and no pair, and nothing is passed on to anyone but Telegram or Discord, which carry the messages.',
          'Telegram and Discord are third-party services with their own rules: they see the group’s messages and the bot’s private messages, and may process data outside the European Union. See their privacy policies. The bot only draws when you ask it to: this processing is part of the service you request (GDPR, article 6.1.b). For access or deletion, write to the contact address.',
        ],
      },
      {
        titre: 'AI assistants (MCP)',
        blocs: [
          'The site also offers a public MCP server, to run a draw from an AI assistant (Claude, ChatGPT, Claude Code…). Here too the protection differs from the website: there is no browser to encrypt, so the server receives first names, exclusions, place, budget, notes and gift ideas in clear, for the time of the call. It draws, encrypts each assignment with a fresh key, publishes only the encrypted texts (as the website does for short links), returns the links, then forgets the rest. No first name is written to the server or to the logs, and the pairs are only returned if the assistant asks for them. To add someone after the draw, the assistant sends the draw’s links back: the server decrypts them for the time of the call, changes the assignment of the person who gives up their recipient, encrypts the newcomer’s and forgets the rest.',
          'The assistant you use and its provider, however, see the first names and the links, so they can open the links: this is the same level of trust as an organiser preparing the links by hand. Their rules are their own; see their privacy policy. So that nobody sees the pairs, not even the assistant, ask it for an ‘everyone signs up’ group instead: it creates the group without any name. The draw is deleted 30 days after the end of the event, or 90 days after creation with no date, or right away on request (the delete tool). Rate limiting relies on the caller’s IP address, without keeping it. How to connect an assistant: [With an AI assistant](#assistant-ia).',
        ],
      },
      {
        titre: 'Party mode and long fallback links',
        blocs: [
          'Party mode adds no sending: the phone is passed from hand to hand. But the encrypted draw is published to the server as soon as it is made, even if you then only use party mode.',
          'Nor do the long fallback links (those starting with #1.) send anything: the encrypted text is in the link itself, and only that link opens it.',
        ],
      },
      {
        titre: 'Bot check',
        blocs: [
          'When you create a group, sign up, add an email address or publish a draw as short links, the app asks Cloudflare Turnstile to check that you are not a robot. Turnstile’s script is only loaded at that moment, never on the home page or when you open a link. If Turnstile does not load, a draw falls back to long links and nothing is lost.',
          'According to Turnstile’s privacy addendum, Cloudflare then processes technical signals: your IP address, the TLS fingerprint, the User-Agent header, the site key and its origin. They are used only to detect and block robots, never to track you or for advertising, and no advertising cookie is set. The app’s server sends your IP address and the verification token to Cloudflare to validate it, without keeping it. Details in the [Turnstile privacy addendum](https://www.cloudflare.com/turnstile-privacy-policy).',
        ],
      },
      {
        titre: 'IP addresses and logs',
        blocs: [
          'The app does not keep your IP address. It serves as the key of a temporary counter at Cloudflare, to limit the request rate.',
          'Cloudflare also keeps technical logs of the service (Workers Logs). They contain the date, the method, the response code and the requested path (the draw’s identifier and the link’s position, or the group’s and the participant’s identifiers), information Cloudflare attaches to the request (request.cf, for example the country, approximate city and network), plus the request headers, which may include your IP address. They never contain the key, which stays after the # and is not sent, or the content of requests. Cloudflare keeps them for 7 days at most.',
        ],
      },
      {
        titre: 'Recipients',
        blocs: [
          'Cloudflare, Inc. hosts the app, keeps the encrypted texts on its server and holds the logs described above. Resend sends the confirmation and reminder emails, only if you left an address: it sees that address, the time and the text of the email, and keeps sending records under its own policy. The publisher passes data to no one else.',
        ],
      },
      {
        titre: 'Legal basis',
        blocs: [
          'Keeping short links and groups is part of the service you ask for (GDPR, article 6.1.b): without it, there would be no short link and no sign-up. Email reminders rest on your consent (article 6.1.a): you ask for them by leaving your address, and you can stop them at any time, in one click. Rate limiting and the bot check rest on the legitimate interest of protecting the service from abuse (article 6.1.f).',
        ],
      },
      {
        titre: 'Outside the European Union',
        blocs: [
          'Cloudflare is a US company, so data may be processed outside the European Union. Transfers rely on the EU-US Data Privacy Framework, which Cloudflare has joined, and failing that on standard contractual clauses. Details in [Cloudflare’s privacy policy](https://www.cloudflare.com/privacypolicy/). Resend, which sends the confirmation and reminder emails, is a US company and stores its data in the United States: transfers rely on the EU standard contractual clauses built into its data processing agreement, and on the EU-US Data Privacy Framework, which Resend has joined. Sending records are kept for 30 days. Details in its [privacy policy](https://resend.com/legal/privacy-policy).',
        ],
      },
      {
        titre: 'Your rights',
        blocs: [
          'You can ask for access to your data, to have it corrected or deleted, or its processing restricted. The controller is Alexis Morain: write to [alexis@morain.fr](mailto:alexis@morain.fr).',
          'The right to object applies to rate limiting (article 6.1.f). For the service itself (article 6.1.b) there is no right to object, but everything can be deleted: the organiser does it with ‘Delete this group’, and deletion is automatic anyway.',
          'One limit: encrypted texts don’t identify anyone. The publisher has neither the keys nor the names, and nothing links a text to a person, so there is no way to find ‘your’ data in them.',
          'You can also complain to the [CNIL](https://www.cnil.fr/fr/plaintes), the French data protection authority.',
        ],
      },
    ],
  },
}
