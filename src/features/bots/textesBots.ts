/**
 * Les textes de la page « Avec Telegram ou Discord » : chargés avec elle, hors du paquet principal.
 * Dits sans détour : contrairement au site, un bot est un serveur qui voit les prénoms et les paires.
 */
export const botsFr = {
  lien: 'Tu préfères Telegram ou Discord ? Un bot tire au sort dans ton groupe.',
  titre: 'Avec Telegram ou Discord',
  chapo:
    'Un bot lance le Secret Santa dans ton groupe ou ton serveur, chacun s’inscrit d’un bouton et reçoit sa cible en message privé.',
  etapesTitre: 'Comment ça marche',
  etapes: [
    'Quelqu’un écrit /secretsanta, avec en option un budget, une date et la langue (par exemple /secretsanta 20 € 24/12/2026).',
    'Chacun appuie sur « Je participe ». La liste des inscrits se met à jour.',
    'Celui qui a lancé, ou un administrateur du groupe, appuie sur « Tirer » (3 inscrits au moins). Chacun reçoit en privé le prénom de la personne à qui offrir, avec le budget et la date.',
    'Le groupe voit seulement que le tirage est fait. Sur Telegram, chacun doit d’abord ouvrir le bot en privé (le bot le dit avant de tirer) ; sur Discord, les messages privés doivent être ouverts.',
  ],
  ajouter: 'Ajouter le bot',
  telegram: 'Ajouter sur Telegram',
  discord: 'Ajouter sur Discord',
  indisponible: 'Les bots ne sont pas encore disponibles.',
  limitesTitre: 'Ce que le bot voit, et ce qu’il ne fait pas',
  voit: 'Contrairement au site, le bot lit les prénoms et garde les paires en clair : c’est inévitable, un bot est un serveur. Il garde les identifiants, les prénoms, le budget, la date et qui offre à qui, pour pouvoir renvoyer un message. Tout est effacé 30 jours après le jour de l’événement (60 jours après la création sans date).',
  tiers:
    'Telegram et Discord sont des services tiers, avec leurs propres règles : ils voient les messages du groupe et les messages privés du bot.',
  limites:
    'Pas d’exclusions (les couples) ni de messagerie anonyme dans cette version : pour cela, utilise le site.',
  confidentialite: 'Confidentialité',
  retour: 'Retour à l’accueil',
}

export const botsEn: typeof botsFr = {
  lien: 'Prefer Telegram or Discord? A bot draws names in your group.',
  titre: 'With Telegram or Discord',
  chapo:
    'A bot starts the Secret Santa in your group or server, everyone joins with a button and gets their target in a private message.',
  etapesTitre: 'How it works',
  etapes: [
    'Someone types /secretsanta, optionally with a budget, a date and the language (for example /secretsanta 20 € 24/12/2026).',
    'Everyone presses “I’m in”. The list of people updates.',
    'Whoever started it, or a group admin, presses “Draw” (3 people at least). Everyone gets, in private, the name of the person to buy for, with the budget and the date.',
    'The group only sees that the draw is done. On Telegram, everyone must first open the bot in private (the bot says so before drawing); on Discord, direct messages must be open.',
  ],
  ajouter: 'Add the bot',
  telegram: 'Add on Telegram',
  discord: 'Add on Discord',
  indisponible: 'The bots are not available yet.',
  limitesTitre: 'What the bot sees, and what it does not do',
  voit: 'Unlike the website, the bot reads the first names and keeps the pairs in clear: it cannot be otherwise, a bot is a server. It keeps the identifiers, first names, budget, date and who gives to whom, so it can resend a message. Everything is deleted 30 days after the day of the event (60 days after creation without a date).',
  tiers:
    'Telegram and Discord are third-party services with their own rules: they see the group’s messages and the bot’s private messages.',
  limites:
    'No exclusions (couples) and no anonymous messaging in this version: use the website for those.',
  confidentialite: 'Privacy',
  retour: 'Back to home',
}

export const botsDe = (langue: string) => (langue === 'en' ? botsEn : botsFr)
