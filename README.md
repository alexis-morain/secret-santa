# Secret Santa

Tirage au sort Secret Santa en ligne, gratuit et sans compte. L'organisateur saisit le groupe, l'appli tire au sort dans son navigateur et donne à chacun un lien court qui ne montre que sa cible. Ou bien chacun s'inscrit lui-même avec un lien d'invitation. Dans les deux cas, aucun prénom n'est lisible par le serveur.

**En ligne : https://alexis.morain.fr/secretsanta/** (en anglais : `/secretsanta/en/`)

![Accueil : la carte de Noël où l'on écrit le groupe](docs/captures/accueil.webp)

## Comment ça marche

1. **L'organisateur écrit le groupe.** Les prénoms deviennent des étiquettes de cadeau. Il peut ajouter la date, le lieu, le budget, une note pour tous, et une idée de cadeau pour chacun.
2. **Il pose les exclusions.** « Alice ne tire pas Bastien », ou un couple dans les deux sens. Si les exclusions rendent le tirage impossible, l'appli le dit avant de tirer et nomme qui bloque.
3. **Il lance le tirage.** Personne ne se tire soi-même, et chaque attribution possible a la même chance de sortir.
4. **Chacun reçoit son lien**, par le partage du téléphone, WhatsApp, SMS, mail ou copie. Une case « Envoyé » suit qui l'a reçu. Ou bien, tout le monde est dans la même pièce : le **mode soirée** fait passer le téléphone de main en main.
5. **Chacun ouvre son lien** et déplie le papier : il voit sa cible, son idée de cadeau et les infos de la soirée. Rien d'autre.

![Saisie du groupe, des exclusions et des infos de la soirée](docs/captures/saisie.webp)

![Après le tirage : un lien par personne, avec les boutons de partage](docs/captures/partage.webp)

|                             Mode soirée                              |                       Sa cible, puis on cache                       |                            Le lien reçu                             |                                Le papier déplié                                |
| :------------------------------------------------------------------: | :-----------------------------------------------------------------: | :-----------------------------------------------------------------: | :----------------------------------------------------------------------------: |
| ![Mode soirée : chacun touche son prénom](docs/captures/soiree.webp) | ![Mode soirée : la cible affichée](docs/captures/soiree-cible.webp) | ![Lien reçu : le papier encore plié](docs/captures/lien-ferme.webp) | ![Lien ouvert : la cible sur le papier déplié](docs/captures/lien-ouvert.webp) |

## Chacun s'inscrit lui-même

Pour un groupe où personne, organisateur compris, ne doit voir les paires :

1. **L'organisateur crée le groupe** (date, lieu, budget, notes, exclusions) et partage un lien d'invitation. Il garde son lien d'organisateur : rien ne permet de le récupérer.
2. **Chacun s'inscrit** avec son prénom, son idée de cadeau et, s'il veut, son adresse pour les rappels. Il reçoit son lien personnel.
3. **L'organisateur lance le tirage** quand tout le monde est là. Il peut participer lui aussi et modifier les infos de l'événement à tout moment ; il ne voit jamais qui offre à qui.
4. **Chacun ouvre son lien personnel** : sa cible, l'idée de cadeau à jour, et une **messagerie anonyme** pour poser une question à sa cible ou répondre à son Santa.

Prénoms, idées et messages sont chiffrés dans le navigateur avec une clé qui reste dans le lien d'invitation. Le serveur voit la date de l'événement, le nombre d'inscrits, les horaires et des identifiants anonymes, jamais un prénom. Tout est effacé 30 jours après l'événement.

|                                                L'invitation                                                 |                                        Sa cible                                         |                                    La messagerie anonyme                                     |
| :---------------------------------------------------------------------------------------------------------: | :-------------------------------------------------------------------------------------: | :------------------------------------------------------------------------------------------: |
| ![Invitation : prénom, idée de cadeau, adresse pour les rappels](docs/captures/inscription-invitation.webp) | ![Page personnelle : la cible et ses infos](docs/captures/inscription-perso-cible.webp) | ![Messagerie : un message du Santa et la réponse](docs/captures/inscription-messagerie.webp) |

![Page de l'organisateur : infos, lien d'invitation, inscrits, exclusions](docs/captures/inscription-organisateur.webp)

## Ce que fait l'appli

- Tirage équitable avec exclusions, et diagnostic clair quand elles bloquent.
- Un lien court par participant (environ 75 caractères), avec suivi des envois. Si le serveur ne répond pas, des liens plus longs, sans serveur, prennent le relais sans rien perdre.
- Mode soirée, sans aucun lien à envoyer.
- Idées de cadeau : une idée ou un lien de liste par personne, vu seulement par celui qui la tire. Les liens ne s'ouvrent qu'en `http` ou `https`, avec le domaine affiché.
- Le groupe et le tirage restent dans le navigateur de l'organisateur : un rechargement ne perd rien. Un bouton efface tout, serveur compris.
- D'une année sur l'autre : « Garder ce groupe pour l'an prochain » télécharge un fichier (prénoms, exclusions, paires tirées). L'année suivante, on le reprend et on coche « Pas la même personne que l'an dernier ».
- Mode « chacun s'inscrit lui-même » : rappels par mail facultatifs avec confirmation de l'adresse, 7 jours et la veille de l'événement, sans cible ni lien dans le mail, désinscription en un clic ; l'adresse est gardée en clair pour l'envoi et effacée après le rappel de la veille.
- Anti-robots : Cloudflare Turnstile (sans cookie publicitaire) sur la création de groupe, l'inscription, l'ajout d'une adresse mail et la publication d'un tirage en liens courts. Son script n'est chargé qu'à ces moments-là, jamais sur l'accueil ni à l'ouverture d'un lien ; s'il ne se charge pas, un tirage retombe sur les liens longs.
- En français et en anglais britannique, selon la langue du navigateur ou au choix.
- Animations coupées quand le système demande moins de mouvement.

![La version anglaise](docs/captures/accueil-en.webp)

## Comment le secret est gardé

Le tirage et le chiffrement se font dans le navigateur de l'organisateur. Chaque mission (donneur, cible, idée, date, lieu, budget, note) est chiffrée en AES-GCM par WebCrypto, avec une clé neuve pour chaque lien.

**Lien court, `https://alexis.morain.fr/secretsanta/#2.<id><rang>.<clé>` (environ 75 caractères).** Le texte chiffré est gardé par un petit serveur (un Durable Object Cloudflare par tirage) sous l'id du tirage et le rang du participant. La clé de 22 caractères n'est que dans le lien, après le `#` : le navigateur ne l'envoie jamais, et les aperçus de lien des messageries ne la voient pas. À l'ouverture, le navigateur demande le texte au serveur puis le déchiffre avec la clé. Un texte modifié est rejeté.

_Ce que le serveur reçoit_ : les textes chiffrés, illisibles sans les liens, et la date d'effacement (30 jours après l'événement, ou 90 jours après le tirage sans date). Il voit aussi le nombre de participants et les horaires des requêtes. _Ce qu'il ne reçoit jamais_ : les prénoms, les clés, les paires. Un nouveau tirage, ou « Effacer ce groupe », supprime l'ancien tirage du serveur. Le mode soirée n'envoie rien de plus.

**Lien long, `#1.<clé>.<données chiffrées>`.** Si le serveur ne répond pas au moment du tirage (hors ligne, panne, limite), l'organisateur garde ces liens, qui contiennent tout et marchent sans serveur. Ils restent lisibles pour toujours, comme les liens `#1.` déjà envoyés. Le protocole est détaillé dans [`docs/protocole.md`](docs/protocole.md).

La page ne charge rien d'ailleurs : polices et images hébergées avec le site, aucun script tiers, aucune mesure d'audience. Les en-têtes (`config/_headers`) imposent une CSP stricte (`default-src 'none'`, scripts, styles et requêtes réseau vers le site seulement), `Referrer-Policy: no-referrer`, et interdisent d'afficher l'appli dans une autre page. Les dépendances livrées sont auditées à chaque passage de la CI.

Les mentions légales (`#mentions-legales`) et la page de confidentialité (`#confidentialite`) sont deux vues de l'appli, liées depuis le pied de page, en français et en anglais (`src/i18n/legal.ts`). Chaque affirmation de la confidentialité doit rester vraie : à relire quand le serveur change ce qu'il garde ou ce que Cloudflare journalise.

Limite assumée du mode « j'écris tous les prénoms » : l'organisateur a tous les liens entre les mains, il peut donc ouvrir ceux des autres. L'appli ne lui montre jamais les paires en clair, mais elle ne peut pas l'empêcher de tricher. Pour un tirage où personne ne voit les paires, il y a le mode « chacun s'inscrit lui-même » (plus haut).

Le fichier « pour l'an prochain » ne contient ni les liens ni les paires en clair : chaque paire y est une empreinte SHA-256 salée. Elle évite de lire qui a offert à qui d'un coup d'œil, sans être un secret fort : avec la liste des prénoms, on retrouve les paires en essayant toutes les combinaisons.

Les liens de la première version (`?data=...`, décembre 2025) n'étaient qu'encodés en Base64, lisibles par n'importe qui. Ils restent lisibles par cette version.

## Le tirage

Une permutation est tirée par Fisher-Yates avec `crypto.getRandomValues`, puis rejetée si quelqu'un se tire lui-même ou si une exclusion est violée. On recommence jusqu'à une permutation valide : chaque attribution valide a donc exactement la même probabilité. Si les exclusions sont si serrées que le rejet n'aboutit pas, un appariement biparti donne une attribution valide (sans garantie d'uniformité dans ce cas rare). Quand aucune attribution n'existe, le théorème de Hall sert à nommer qui bloque.

Le moteur (`src/domain/tirage.ts`) est une fonction pure. Il est testé par propriétés avec fast-check sur des milliers de groupes, et sa distribution est vérifiée par un test du khi-deux.

## Qualité

Chaque pull request passe par la CI avant fusion :

- typecheck, lint, format ;
- tests unitaires et de composants (Vitest) ;
- parcours de bout en bout Playwright sur ordinateur, Android et iPhone, sous la vraie CSP, avec un audit d'accessibilité axe à zéro défaut ;
- Lighthouse : au moins 95 sur les quatre axes ;
- `npm audit` des dépendances livrées.

Les mêmes parcours sont rejoués sur le site en ligne après chaque déploiement.

## Bots Telegram et Discord

<img src="docs/bots/logo.webp" alt="Logo des bots : un cadeau rouge, ruban doré, sous la neige" width="96" align="right">

- **Telegram** : [@SecretSantaTirageBot](https://t.me/SecretSantaTirageBot). Ajoute-le à un groupe et écris `/secretsanta`.
- **Discord** : [ajouter « Secret Santa » à un serveur](https://discord.com/oauth2/authorize?client_id=1582285738668466360&scope=bot%20applications.commands&permissions=0) (aucune permission demandée), puis `/secretsanta` dans un salon.

Dans un groupe Telegram ou un serveur Discord, `/secretsanta [budget] [date] [fr|en]` poste un message avec « Je participe », « Je me retire », « Tirer » et « Annuler » ; celui qui a lancé, ou un administrateur du salon, tire (3 inscrits au moins) avec le moteur du site, et chacun reçoit sa cible en message privé. Le groupe voit seulement que le tirage est fait. Pas d'exclusions ni de messagerie dans cette version.

**Contrairement au site, un bot voit les prénoms et les paires en clair** (c'est un serveur, il doit pouvoir renvoyer un message). Un Durable Object par partie (`Partie`) garde identifiants, prénoms, budget, date et paires, et efface tout 30 jours après le jour de l'événement, ou 60 jours après la création sans date. Aucun journal ne contient de prénom. Telegram et Discord sont des services tiers, avec leurs propres règles.

- Telegram : webhook `POST /secretsanta/api/telegram`, en-tête `X-Telegram-Bot-Api-Secret-Token` comparé en temps constant. Le bot n'écrit qu'à ceux qui l'ont ouvert en privé : il le vérifie avant de tirer (cinq à la fois, sans accuser quiconque en cas de limite de débit) et donne, dans un seul message édité, le lien `t.me/<bot>?start=…`. Il répond tout de suite au webhook, travaille ensuite (`waitUntil`), et ne traite qu'une fois chaque `update_id`.
- Discord : endpoint d'interactions `POST /secretsanta/api/discord`, signature Ed25519 vérifiée (WebCrypto), PING répondu. La requête doit dater de moins de 5 minutes. Le tirage est acquitté tout de suite (type 6), les messages privés partent ensuite et le message du salon est mis à jour par le webhook de suivi ; un message qui ne part pas est nommé, avec sa raison, et « Renvoyer les messages » le renvoie.
- Sans les secrets, ces routes répondent 503 `bot-non-configure`. Aucun test ne fait de vraie requête vers Telegram ou Discord : les clients sont injectés.

Mise en place au déploiement :

```sh
wrangler secret put TELEGRAM_BOT_TOKEN
wrangler secret put TELEGRAM_WEBHOOK_SECRET     # 8 à 256 caractères : lettres, chiffres, _ et -
wrangler secret put DISCORD_BOT_TOKEN
# variables publiques de wrangler.jsonc : TELEGRAM_BOT_NOM, DISCORD_PUBLIC_KEY, DISCORD_APPLICATION_ID
npm run deploy
TELEGRAM_BOT_TOKEN=… TELEGRAM_WEBHOOK_SECRET=… node outils/telegram-webhook.ts
DISCORD_BOT_TOKEN=… DISCORD_APPLICATION_ID=… node outils/discord-commandes.ts
# portail Discord : « Interactions Endpoint URL » = https://alexis.morain.fr/secretsanta/api/discord
```

Le site a une page « Avec Telegram ou Discord » (`#bots`, chargée à la demande) : elle ne montre les liens d'ajout que si le bot est configuré (nom ou identifiant, et jeton posé). Logo et bannière des bots : dessins vectoriels aux couleurs du site.

![La bannière des bots](docs/bots/banniere.webp)

## Développer

```sh
npm ci
npm run dev          # http://localhost:5173/secretsanta/
npm test             # tests unitaires et de composants (Vitest)
npm run e2e          # parcours Playwright (E2E_URL=... : le site en ligne, voir ci-dessous)
npm run typecheck
npm run lint
npm run build        # dist/secretsanta/
npm run lighthouse   # après le build
```

Sur le site en ligne (`E2E_URL`), le vrai Turnstile refuse les navigateurs pilotés : les tests qui créent un groupe, inscrivent, ajoutent une adresse ou publient un tirage sont sautés (avec leur raison), et un test vérifie que les liens longs de repli marchent quand Turnstile refuse. Le reste (accueil, anciens liens, pages légales, accessibilité, mouvement, CSP) tourne tel quel, avec un délai de 60 s.

Déploiement : Cloudflare Workers (assets statiques), `npm run deploy`. La configuration est dans `wrangler.jsonc`.

Secrets du Worker, posés avec `wrangler secret put` et jamais dans le dépôt : `RESEND_API_KEY` (rappels), `TURNSTILE_SECRET` (siteverify), `SEL_ADRESSES` (empreintes d'adresses, obligatoire : sans lui les routes mail répondent 500). La clé publique du widget (`TURNSTILE_SITEKEY`) est une variable de `wrangler.jsonc`. En local, les e2e et les tests posent les clés de test de Cloudflare (`1x00000000000000000000AA` / `1x0000000000000000000000000000000AA`, toujours valides ; la paire `2x…`, toujours refusée, sert au test d'échec) par `--var` ou par la config de Vitest, jamais en production.

## Structure

- `src/domain/` : règles pures (tirage, exclusions, noms, hasard, idées de cadeau), sans dépendance à l'interface.
- `src/crypto/` : liens chiffrés, lecture des anciens liens Base64, empreintes des paires passées.
- `src/features/` : écrans (organisateur, révélation, mode soirée, pages légales) et composants communs.
- `src/i18n/` : textes français et anglais, langue, dates.
- `src/styles.css` : jetons de couleur, typographie et styles.
- `e2e/` : parcours Playwright.

## Images

Aucune image générée. Les illustrations du site sont du domaine public ou en CC0, et créditées en pied de page :

- _Merry Christmas! (Frohe Weihnachten!)_, Moriz Jung, Wiener Werkstätte, 1907, The Metropolitan Museum of Art ;
- _Merry Christmas (Fröhliche Weihnachten)_, Fritz Zeymer, Wiener Werkstätte, 1910, The Metropolitan Museum of Art ;
- _A Merry Christmas and a Happy New Year_, Winslow Homer, Harper's Weekly, 1859, Art Institute of Chicago ;
- _A Merry Christmas_, Henri de Toulouse-Lautrec, 1896, Art Institute of Chicago ;
- _Santa Claus_, photographie anonyme, vers 1895, Library of Congress.

Polices : Libre Franklin et Source Serif 4 (SIL Open Font License), hébergées avec le site.

## Soutenir

Secret Santa est gratuit et sans publicité. Si tu veux aider à le garder en ligne : [la page de soutien](https://alexis.morain.fr/secretsanta/#soutenir) ou [GitHub Sponsors](https://github.com/sponsors/alexis-morain). Soutien volontaire, sans contrepartie, pas de reçu fiscal.

## Licence

MIT. Projet d'[Alexis Morain](https://www.linkedin.com/in/alexis-morain/).
