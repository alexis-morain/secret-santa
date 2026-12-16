/**
 * Les textes de la page « Avec un assistant IA » : chargés avec elle, hors du paquet principal.
 * Les liens s'écrivent [texte](adresse). Le compromis est dit sans détour : par MCP, le serveur
 * et l'assistant voient les prénoms. Menus vérifiés le 16/12/2026 dans les docs de Claude
 * (claude.com/docs/connectors/custom/remote-mcp) et d'OpenAI (developer-mode).
 */
const N = '\u00a0'

/** Espaces insécables du français : avant « : ; ? ! » et après « « » (comme les pages légales). */
const typographie = <T extends Record<string, string>>(textes: T): T =>
  Object.fromEntries(
    Object.entries(textes).map(([cle, texte]) => [
      cle,
      texte.replace(/ ([:;?!»])/g, `${N}$1`).replace(/« /g, `«${N}`),
    ]),
  ) as T

export const assistantFr = typographie({
  titre: 'Avec un assistant IA',
  chapo:
    'Claude ou ChatGPT peuvent faire le tirage à ta place. Tu leur donnes les prénoms et les règles, ils te rendent un lien par personne, les mêmes que sur le site.',
  adresseTitre: 'L’adresse du serveur',
  adresseAide:
    'C’est un serveur MCP, sans compte ni clé. Ajoute-le une fois à ton assistant, il s’en sert ensuite quand tu lui parles de Secret Santa.',
  copierAdresse: 'Copier l’adresse',
  adresseCopiee: 'Adresse copiée.',
  copierCommande: 'Copier la commande',
  commandeCopiee: 'Commande copiée.',
  copieImpossible: 'Copie impossible : sélectionne le texte ici.',
  brancherTitre: 'Le brancher',
  claudeTitre: 'Claude, sur le site ou l’application de bureau',
  claude:
    'Ouvre [les connecteurs de Claude](https://claude.ai/customize/connectors), choisis « Ajouter » puis « Ajouter un connecteur personnalisé ». Colle l’adresse, sans connexion ni clé, et valide. Sur un compte Team ou Enterprise, c’est le propriétaire de l’organisation qui l’ajoute.',
  claudeCodeTitre: 'Claude Code',
  claudeCode: 'Dans un terminal :',
  chatgptTitre: 'ChatGPT',
  chatgpt:
    'Sur le site de ChatGPT, ouvre [les plugins de ChatGPT](https://chatgpt.com/plugins), appuie sur « + » puis ajoute un serveur MCP personnalisé. Colle l’adresse, choisis « sans authentification », accepte l’avertissement et crée le plugin. Dans une conversation, tape @ pour le choisir. Un espace de travail d’entreprise peut l’interdire.',
  demanderTitre: 'Ensuite, demande-lui',
  demander:
    'Par exemple : « Fais un Secret Santa entre Léa, Malik, Inès et Tom. Léa et Malik sont en couple. Budget 20 €, échange le 24 décembre. » L’assistant vérifie que le tirage est possible, le fait et te rend les liens à envoyer. Il sait aussi ajouter quelqu’un qui arrive après le tirage, sans tout refaire, et effacer un tirage.',
  voitTitre: 'Ce que voient le serveur et l’assistant',
  serveur:
    'Sur le site, les prénoms ne quittent jamais ton navigateur. Avec un assistant, il n’y a pas de navigateur pour chiffrer : le serveur reçoit les prénoms, les règles, le lieu, le budget et les idées de cadeau le temps de l’appel. Il tire, chiffre chaque lien et ne garde que des textes chiffrés. Aucun prénom n’est écrit sur le serveur ni dans les journaux.',
  assistant:
    'L’assistant et son fournisseur (Anthropic, OpenAI…) voient les prénoms et les liens : ils pourraient ouvrir un lien et connaître une paire. L’assistant a pour consigne de ne pas le faire, mais rien de technique ne l’en empêche.',
  inscription:
    'Pour que personne ne voie les paires, ni toi ni l’assistant, demande-lui plutôt un groupe où chacun s’inscrit. Il le crée sans aucun prénom, chacun s’ajoute avec le lien d’invitation, et tu lances le tirage sur le site.',
  effacement:
    'Le tirage s’efface tout seul 30 jours après la fin de l’événement, ou 90 jours après sa création s’il n’a pas de date.',
  confidentialite: 'Confidentialité',
  retour: 'Retour à l’accueil',
})

export const assistantEn: typeof assistantFr = {
  titre: 'With an AI assistant',
  chapo:
    'Claude or ChatGPT can run the draw for you. You give them the names and the rules, they give you back one link per person, the same links as on the website.',
  adresseTitre: 'The server address',
  adresseAide:
    'It is an MCP server, with no account and no key. Add it to your assistant once, and it uses it whenever you mention Secret Santa.',
  copierAdresse: 'Copy the address',
  adresseCopiee: 'Address copied.',
  copierCommande: 'Copy the command',
  commandeCopiee: 'Command copied.',
  copieImpossible: 'Copy failed: select the text here.',
  brancherTitre: 'Connect it',
  claudeTitre: 'Claude, on the website or the desktop app',
  claude:
    'Open [Claude’s connectors](https://claude.ai/customize/connectors), choose “Add”, then “Add custom connector”. Paste the address, with no sign-in or key, and confirm. On a Team or Enterprise plan, the organization’s owner adds it.',
  claudeCodeTitre: 'Claude Code',
  claudeCode: 'In a terminal:',
  chatgptTitre: 'ChatGPT',
  chatgpt:
    'On the ChatGPT website, open [ChatGPT’s plugins](https://chatgpt.com/plugins), press “+”, then add a custom MCP server. Paste the address, choose “No authentication”, accept the warning and create the plugin. In a conversation, type @ to pick it. A company workspace may block this.',
  demanderTitre: 'Then ask',
  demander:
    'For example: “Run a Secret Santa for Lea, Malik, Ines and Tom. Lea and Malik are a couple. Budget 20 €, exchange on 24 December.” The assistant checks the draw is possible, runs it and gives you the links to send. It can also add someone who joins after the draw, without starting over, and erase a draw.',
  voitTitre: 'What the server and the assistant see',
  serveur:
    'On the website, names never leave your browser. With an assistant, there is no browser to encrypt: the server receives the names, the rules, the place, the budget and the gift ideas for the time of the call. It draws, encrypts each link and keeps only encrypted texts. No name is written to the server or to the logs.',
  assistant:
    'The assistant and its provider (Anthropic, OpenAI…) see the names and the links: they could open a link and learn a pair. The assistant is told not to, but nothing technical stops it.',
  inscription:
    'So that nobody sees the pairs, neither you nor the assistant, ask it for a group where everyone signs up instead. It creates the group without any name, everyone joins with the invitation link, and you run the draw on the website.',
  effacement:
    'The draw erases itself 30 days after the end of the event, or 90 days after it was created if it has no date.',
  confidentialite: 'Privacy',
  retour: 'Back to home',
}

export const assistantDe = (langue: string) => (langue === 'en' ? assistantEn : assistantFr)
