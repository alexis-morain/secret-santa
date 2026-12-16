# MCP public

Un serveur MCP distant pour faire un tirage depuis un assistant IA. Il est sur le Worker du
site, sans compte ni OAuth :

```
https://alexis.morain.fr/secretsanta/mcp
```

Streamable HTTP, **sans état** : pas de session, pas de flux serveur (seul POST répond, GET et
DELETE donnent 405), réponses en JSON. Bibliothèque : le SDK officiel `@modelcontextprotocol/server`
(2.4.0, avec `zod` pour les schémas), transport web standard, un serveur neuf par requête. Le paquet
`agents` (`createMcpHandler`) n'a pas été retenu : il apporte vite, rollup, postcss et d'autres
paquets dont `npm audit --omit=dev` (CI) relève des failles, pour un gain nul ici. Le code est dans `worker/mcp/` : `route.ts` (origine, limites, transport), `textes.ts` (tout ce que le MCP écrit, fr et en), `serveur.ts` (outils,
schémas, descriptions), `outils.ts` (ce que fait chaque outil, sans le protocole).

## Se connecter

- **Claude Code** : `claude mcp add --transport http secret-santa https://alexis.morain.fr/secretsanta/mcp`
- **Claude (claude.ai, bureau)** : Personnaliser → Connecteurs (`claude.ai/customize/connectors`) →
  Ajouter → Ajouter un connecteur personnalisé, adresse ci-dessus, sans connexion. Team et
  Enterprise : le propriétaire de l'organisation l'ajoute.
- **ChatGPT** (site web) : page Plugins (`chatgpt.com/plugins`) → « + » → Add custom MCP server,
  adresse ci-dessus, « No authentication », puis `@` dans une conversation. L'ancien chemin
  « Connecteurs → mode développeur » a été remplacé (doc OpenAI consultée le 16/12/2026).
- **Sur le site** : la page « Avec un assistant IA » (`#assistant-ia`, lien « Avec un assistant IA » dans le
  pied de page du site, à côté d'un lien vers la page des bots) donne l'adresse avec un bouton copier, ces étapes et le compromis de
  confidentialité, en français et en anglais (`src/features/assistant/`). Ce n'est pas une
  publication en annuaire.
- **Inspecteur MCP** : `npx @modelcontextprotocol/inspector`, transport « Streamable HTTP ».
- **En local** : `npx wrangler dev --var URL_PUBLIQUE:http://localhost:8787/secretsanta`, puis
  `http://localhost:8787/secretsanta/mcp`. Sans la variable, les liens rendus pointent sur le site
  public.

## Outils

Noms et descriptions en anglais (les modèles les choisissent mieux) ; les réponses sont en
français ou en anglais selon le paramètre `langue` (défaut : `fr`).

| Outil          | Rôle                                                                                                                          | Annotations                |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| `check_draw`   | Un tirage est-il possible (participants, `exclusions`, `couples`) ? Sinon, la raison en nommant qui bloque. Ne garde rien.    | lecture seule, idempotent  |
| `create_draw`  | Tire, chiffre une mission par personne, publie les textes chiffrés. Rend un lien par prénom, l'id et le jeton de suppression. | écrit, non destructif      |
| `create_group` | Crée un groupe « chacun s'inscrit » : lien d'invitation (à partager) et lien d'organisateur (secret).                         | écrit, non destructif      |
| `add_to_draw`  | Ajoute une personne après le tirage (A → Nouveau → B). Rend le seul lien du nouveau ; le lien de A garde son adresse.         | destructif, non idempotent |
| `delete_draw`  | Efface un tirage (id + jeton de suppression). Les liens cessent de marcher. Un second appel dit « déjà effacé », sans erreur. | destructif, idempotent     |

`create_draw` reprend les règles du site : 2 à 100 participants (ce que le Durable Object `Tirage`
accepte), au plus 50 couples (100 personnes) et 2450 exclusions (50 × 49, comme l'API du site) ; une
exclusion ou un couple d'une personne avec elle-même est refusé. Le modèle reçoit la consigne de ne
jamais ouvrir les liens ni annoncer une paire, de les remettre à l'organisateur et de ne pas
commenter celui de l'utilisateur s'il participe. Prénoms nettoyés et doublons refusés comme dans
l'appli, exclusions et couples, date (`AAAA-MM-JJ`, mêmes bornes que l'API), lieu, budget, notes,
une idée de cadeau par personne. **Les paires ne sortent que si `montrer_paires` est vrai** (faux
par défaut).

**Effacement** : 30 jours après la fin de l'événement (fin du jour de l'événement + 30 jours, soit
le début de ce jour + 31 jours : échange le 19/12, effacement le 19/01), ou 90 jours après la
création sans date. C'est le calcul du site (`echeanceServeur`, Durable Object `Tirage`) ; la
réponse de `create_draw` donne la date exacte et dit laquelle des deux règles s'applique.

**Réponse de `create_draw`** : deux blocs de texte. Le premier est lisible tel quel par
l'organisateur : la liste « prénom : lien », puis la date d'effacement, l'id et le jeton (à garder
pour effacer ou ajouter quelqu'un). Le second, annoté `audience: ["assistant"]`, est une consigne
courte au modèle (n'ouvrir aucun lien, n'annoncer aucune paire). La consigne complète est dans la
description de l'outil et les `instructions` d'`initialize`. `structuredContent` porte les mêmes
données (`liens`, `id`, `jetonSuppression`, `effacementLe`, `avecDate`, et `paires` si demandé).

**Couples** : chaque couple s'écrit `{"a": "Léa", "b": "Malik"}`. La première version publiait un
tuple zod, devenu `prefixItems` + `items: false` (JSON Schema 2020-12), que certains clients
(OpenAI notamment) lisent mal. Le schéma publié est maintenant un `anyOf` : l'objet `{a, b}`, ou
un tableau d'exactement deux prénoms (`minItems`/`maxItems` 2, sans `prefixItems`). L'ancienne
forme `["Léa", "Malik"]` reste donc acceptée, sans rien casser ; un test vérifie qu'aucun schéma
ne contient `prefixItems`.

**`idees`** : un objet `{ prénom: idée }`. Chaque clé doit être le prénom d'un participant (casse et
espaces ignorés). Une clé inconnue, ou deux clés pour la même personne (« Léa » et « léa »), est
refusée avec une erreur qui nomme la clé, et rien n'est tiré ni publié : une idée oubliée en
silence ou attribuée à la mauvaise personne serait pire qu'un refus.

## Ajouter une personne après le tirage (`add_to_draw`)

Comme sur le site en mode liens : A cède sa cible B au nouveau, A → Nouveau → B. Personne d'autre
ne change. Entrées : `id`, `jeton` (de suppression), `liens` (ceux du tirage, y compris ceux
ajoutés avant), `nouveau`, `donneur` (A ; absent : tiré au hasard parmi `liens`), `idee` (pour le
nouveau), `langue`.

Le Durable Object `Tirage` ne garde aucun prénom : seulement un texte chiffré par rang. Le site fait
l'ajout dans le navigateur de l'organisateur, qui a les paires en clair (`retardataire.ts`). Par
MCP, c'est le lien de A qui rend l'ajout possible : il porte le rang et la clé de sa mission. Le
Worker lit le texte chiffré de chaque lien donné (`lire`), le déchiffre le temps de l'appel, trouve
A, rechiffre la mission de A (cible : le nouveau, `changee: true`, avec l'idée donnée) **avec la
même clé** (son adresse ne change pas) et chiffre celle du nouveau (cible : B, avec l'idée que A
avait pour B, lieu, date, budget et notes repris de la mission de A). Puis il appelle
`ajouter(empreinte du jeton, rang de A, …)` du Durable Object, qui vérifie le jeton, remplace le
texte de A et range le nouveau au rang suivant (au plus 10 ajouts, `missionsTardivesMax`).

- Le serveur voit donc les paires des liens donnés le temps de l'appel, comme pour `create_draw`, et
  n'écrit rien en clair. Avec tous les liens, il connaît tout le monde (chacun est la cible de
  quelqu'un) et refuse un prénom déjà présent ; avec une partie des liens, ce contrôle est partiel.
- La réponse ne contient aucune paire : le lien du nouveau, et la phrase « le lien de A garde la
  même adresse mais montre une nouvelle mission ». Au hasard, A n'est pas nommé (le nommer dirait
  qu'il offre au nouveau) : la réponse demande à tout le monde de rouvrir son lien.
- Refus clairs : prénom vide ou déjà dans le tirage, donneur absent des liens, lien illisible ou
  d'un autre tirage, mauvais jeton, tirage effacé, tirage complet. Rien ne change en cas de refus.
  Un lien qui ne se déchiffre pas n'est pas recopié dans l'erreur (sa clé ne repasse pas).
- Ordre des contrôles : le jeton n'est vérifié que par le Durable Object, au moment d'écrire. Avec
  un mauvais jeton et un prénom déjà présent, la réponse dit donc « déjà dans le tirage ». Ce n'est
  pas une fuite (l'appelant a les liens et peut les lire) et rien n'est écrit.
- Limite : sans les liens (perdus par l'assistant), l'ajout est impossible. Le serveur n'a aucun
  moyen de retrouver une clé ; il reste à effacer et refaire.

Les outils réutilisent le moteur et la crypto du site : `tirer` (`src/domain/tirage.ts`),
`hasardCrypto`, `chiffrerMissionCourte` (`src/crypto/lienChiffre.ts`), `fragmentCourt`
(`src/features/commun/liensCourts.ts`), le Durable Object `Tirage`, et les bornes et la validation de
`worker/validation.ts`.

## Le compromis de confidentialité

Sur le site, le serveur ne voit jamais un prénom : tout est chiffré dans le navigateur. Par MCP, il
n'y a pas de navigateur. Le Worker reçoit donc les prénoms (et lieu, budget, notes, idées) **en
clair, le temps de l'appel** : il tire, chiffre chaque mission avec une clé neuve, publie les textes
chiffrés dans le Durable Object `Tirage`, renvoie les liens et oublie le reste. Même précédent que
les bots (`docs/bots/`).

- Aucun prénom n'est écrit en base ni dans un journal : le Durable Object ne garde que des textes
  chiffrés, `onerror` et les erreurs internes ne journalisent rien du contenu. Tests :
  `worker/mcp/mcp.test.ts`, bloc « confidentialité ».
- L'assistant et son fournisseur voient les prénoms et les liens, donc peuvent ouvrir les liens :
  c'est le niveau de confiance de l'organisateur en mode liens. Les descriptions des outils le disent.
- La politique de confidentialité (`src/i18n/legal.ts`, fr et en) a un passage dédié.

## Abus

Pas de Turnstile possible. Deux limiteurs, par adresse :

- `LIMITE_MCP` : 120 appels POST par minute (beaucoup d'utilisateurs partagent l'adresse d'un
  fournisseur de LLM) ;
- créations (`create_draw`, `create_group` et `add_to_draw`, partagées) : 10 par minute, le plafond de la création
  sur le site. C'est le binding `LIMITE_CREATION` avec une clé préfixée `mcp:<adresse>`, donc compté à
  part de celui du site.

Côté CPU : `create_draw` ne tente que 500 permutations (`ESSAIS_MAX`) avant le repli par
appariement, toujours valide ; un cas très serré (50 personnes, chacune exclue de 48 autres) répond
en quelques dizaines de millisecondes. Dans ces cas serrés, la distribution des tirages est moins
uniforme que sur le site (200 000 essais dans le navigateur), jamais invalide. Le corps d'une requête
est limité à 512 Ko, soit le pire appel permis. Pas de plafond global :
si un abus apparaît, la suite est un plafond de tirages par heure dans un Durable Object (à décider,
rien d'inventé ici).

## Limites

- Un appel qui porte un en-tête `Origin` (une page web) n'est accepté que de `alexis.morain.fr`, de
  l'hôte de `URL_PUBLIQUE` ou de `localhost` ; il n'y a pas d'en-têtes CORS et pas de réponse à `OPTIONS` (405) :
  **les clients exécutés dans un navigateur ne sont pas visés**. Les connecteurs des assistants et
  Claude Code appellent depuis un serveur ou un terminal, sans `Origin` ; l'inspecteur MCP passe par
  son propre proxy.
- Le code du MCP est chargé à la demande (`import()` dans `worker/index.ts`) : le SDK et zod ne sont
  évalués qu'au premier appel sur `/secretsanta/mcp`. Ni `config/_headers` ni la CSP ne s'y appliquent
  (ils ne concernent que les assets) et le site garde les siens.
- Protocole : le transport sans état du SDK 2.4 parle le cycle `initialize` (celui de tous les
  clients actuels). Les clients du futur protocole « sans handshake » ne sont pas visés ici.
- Pas d'outil de lecture d'un tirage : un lien se lit sur le site, avec sa clé.
- Pas de publication dans les annuaires MCP avant la phase 5.
