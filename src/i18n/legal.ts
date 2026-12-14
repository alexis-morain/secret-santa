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
          'Contact : voir les [mentions légales de alexis.morain.fr](https://alexis.morain.fr/mentions-legales/).',
        ],
      },
      {
        titre: 'Hébergeur',
        blocs: [
          'Cloudflare, Inc., 101 Townsend St, San Francisco, CA 94107, États-Unis. Site : [cloudflare.com](https://www.cloudflare.com/).',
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
    maj: 'Mise à jour le 15 décembre 2026.',
    sections: [
      {
        titre: 'En bref',
        blocs: [
          'Secret Santa n’utilise aucun cookie, aucune mesure d’audience et aucun script tiers.',
          'Ton groupe et ton tirage restent dans ton navigateur, dans le stockage local de l’appareil. Le choix de la langue y est aussi gardé. « Effacer ce groupe » supprime le groupe et le tirage.',
          'Seuls les liens courts passent par un serveur : voir plus bas.',
        ],
      },
      {
        titre: 'Liens courts',
        blocs: [
          'Quand tu lances un tirage, chaque mission est chiffrée dans ton navigateur, avec une clé neuve par lien. Les textes sont remplis à taille fixe et publiés dans un ordre mélangé : leur taille et leur rang ne disent rien des prénoms. Le serveur les garde. La clé reste dans la partie du lien après le #, que le navigateur n’envoie jamais.',
          'Le serveur ne reçoit jamais les prénoms, les clés ni les paires. Il voit le nombre de liens, l’heure de création et la date d’effacement.',
          'Le tirage est effacé 30 jours après l’événement, ou 90 jours après sa création si tu n’as pas mis de date. Refaire le tirage ou « Effacer ce groupe » l’efface tout de suite.',
          'Si le serveur ne répond pas, l’appli te donne des liens longs à la place.',
        ],
      },
      {
        titre: 'Mode soirée et liens longs',
        blocs: [
          'Le mode soirée n’envoie rien de plus : le téléphone passe de main en main. Les liens longs (ceux qui commencent par #1.) non plus : ils portent eux-mêmes le texte chiffré, que seul leur lien ouvre.',
          'Une précision : le tirage est publié sur le serveur dès qu’il est fait, même si tu n’utilises ensuite que le mode soirée.',
        ],
      },
      {
        titre: 'Adresses IP et journaux',
        blocs: [
          'Cloudflare lit ton adresse IP pour limiter le nombre de requêtes par minute. L’appli ne l’enregistre dans aucune base.',
          'Cloudflare tient aussi des journaux techniques du service (Workers Logs). Ils contiennent la date, la méthode, le code de réponse et le chemin demandé (l’identifiant du tirage et le rang du lien), plus les en-têtes de la requête, qui peuvent inclure ton adresse IP. Ils ne contiennent jamais la clé, qui reste après le # et n’est pas envoyée, ni le contenu des requêtes. Cloudflare les garde 7 jours au plus.',
        ],
      },
      {
        titre: 'Base légale',
        blocs: [
          'Garder les liens courts répond au service que tu demandes (RGPD, article 6.1.b) : sans cela, pas de lien court. La limitation du débit repose sur l’intérêt légitime de protéger le service contre les abus (article 6.1.f).',
        ],
      },
      {
        titre: 'Hors de l’Union européenne',
        blocs: [
          'Cloudflare est une société américaine : les données peuvent être traitées hors de l’Union européenne. Les transferts reposent sur le Data Privacy Framework UE-États-Unis, auquel Cloudflare adhère, et à défaut sur les clauses contractuelles types. Détails dans la [politique de confidentialité de Cloudflare](https://www.cloudflare.com/privacypolicy/).',
        ],
      },
      {
        titre: 'Tes droits',
        blocs: [
          'Tu peux demander l’accès à tes données, leur rectification, leur effacement ou la limitation de leur traitement, et t’y opposer. Le responsable est Alexis Morain : le contact est indiqué dans les [mentions légales](#mentions-legales).',
          'Une limite : les textes chiffrés ne permettent d’identifier personne. L’éditeur n’a ni les clés ni les prénoms, et rien ne relie un texte à une personne. Il ne peut donc pas retrouver « tes » données dedans. L’organisateur peut effacer le tirage quand il veut, et l’effacement est de toute façon automatique.',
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
          'Publication director: Alexis Morain.',
          'Contact: see the [legal notice of alexis.morain.fr](https://alexis.morain.fr/mentions-legales/) (in French).',
        ],
      },
      {
        titre: 'Host',
        blocs: [
          'Cloudflare, Inc., 101 Townsend St, San Francisco, CA 94107, United States. Website: [cloudflare.com](https://www.cloudflare.com/).',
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
    maj: 'Updated 15 December 2026.',
    sections: [
      {
        titre: 'In short',
        blocs: [
          'Secret Santa uses no cookies, no analytics and no third-party scripts.',
          'Your group and your draw stay in your browser, in the device’s local storage. Your choice of language is kept there too. ‘Delete this group’ removes the group and the draw.',
          'Only short links go through a server: see below.',
        ],
      },
      {
        titre: 'Short links',
        blocs: [
          'When you draw names, each assignment is encrypted in your browser, with a new key for each link. The texts are padded to a fixed size and published in a shuffled order, so their size and position say nothing about the names. The server keeps them. The key stays in the part of the link after the #, which the browser never sends.',
          'The server never receives the names, the keys or the pairs. It can see the number of links, the time they were created and the date they will be deleted.',
          'The draw is deleted 30 days after the event, or 90 days after it was created if you set no date. Drawing again or ‘Delete this group’ deletes it straight away.',
          'If the server doesn’t answer, the app gives you long links instead.',
        ],
      },
      {
        titre: 'Party mode and long links',
        blocs: [
          'Party mode sends nothing more: the phone is passed from hand to hand. Neither do long links (those starting with #1.): they carry the encrypted text themselves, and only their own link opens it.',
          'One thing to know: the draw is published to the server as soon as it is made, even if you then only use party mode.',
        ],
      },
      {
        titre: 'IP addresses and logs',
        blocs: [
          'Cloudflare reads your IP address to limit the number of requests per minute. The app does not store it in any database.',
          'Cloudflare also keeps technical logs of the service (Workers Logs). They contain the date, the method, the response code and the requested path (the draw’s identifier and the link’s position), plus the request headers, which may include your IP address. They never contain the key, which stays after the # and is not sent, or the content of requests. Cloudflare keeps them for 7 days at most.',
        ],
      },
      {
        titre: 'Legal basis',
        blocs: [
          'Keeping short links is part of the service you ask for (GDPR, article 6.1.b): without it, there would be no short link. Rate limiting rests on the legitimate interest of protecting the service from abuse (article 6.1.f).',
        ],
      },
      {
        titre: 'Outside the European Union',
        blocs: [
          'Cloudflare is a US company, so data may be processed outside the European Union. Transfers rely on the EU-US Data Privacy Framework, which Cloudflare has joined, and failing that on standard contractual clauses. Details in [Cloudflare’s privacy policy](https://www.cloudflare.com/privacypolicy/).',
        ],
      },
      {
        titre: 'Your rights',
        blocs: [
          'You can ask for access to your data, to have it corrected or deleted, or its processing restricted, and you can object to it. The controller is Alexis Morain: the contact is given in the [legal notice](#mentions-legales).',
          'One limit: encrypted texts don’t identify anyone. The publisher has neither the keys nor the names, and nothing links a text to a person, so there is no way to find ‘your’ data in them. The organiser can delete the draw whenever they like, and it is deleted automatically anyway.',
          'You can also complain to the [CNIL](https://www.cnil.fr/fr/plaintes), the French data protection authority.',
        ],
      },
    ],
  },
}
