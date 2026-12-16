# Protocole du mode « groupe »

Le mode « groupe » ajoute un serveur minimal au Secret Santa. Chacun s'inscrit
par un lien d'invitation, le tirage se fait sans que l'organisateur voie les
paires, et un Santa peut écrire à sa cible sans se faire reconnaître. Le mode
sans serveur (liens chiffrés `#1.…`) reste disponible et inchangé.

Code : `src/crypto/groupe.ts` (navigateur et Worker), `worker/` (API et Durable
Object), `src/domain/tirage.ts` (moteur de tirage, partagé avec le mode sans
serveur).

## Les secrets et ceux qui les détiennent

| Secret                                            | Qui le détient                                                                | Ce que le serveur en voit              |
| ------------------------------------------------- | ----------------------------------------------------------------------------- | -------------------------------------- |
| `Kg`, clé de groupe (AES-GCM 256)                 | Les membres, dans le fragment du lien d'invitation (après `#`, jamais envoyé) | Rien                                   |
| Jeton de participant (32 octets)                  | Son porteur, dans son navigateur et son lien personnel                        | Son empreinte SHA-256                  |
| Jeton d'organisateur (32 octets)                  | L'organisateur                                                                | Son empreinte SHA-256                  |
| Clé privée de messagerie de la cible (ECDH P-256) | La cible                                                                      | Rien (la clé publique est publique)    |
| Clé privée éphémère du Santa (ECDH P-256)         | Le Santa, une par fil, gardée dans son navigateur                             | Rien (la clé publique est dans le fil) |

## Qui voit quoi

| Donnée                                            | Serveur                                | Membre du groupe          | Organisateur | Santa et cible                                     |
| ------------------------------------------------- | -------------------------------------- | ------------------------- | ------------ | -------------------------------------------------- |
| Prénoms, idées, infos de l'événement              | octets chiffrés                        | lisible (il a `Kg`)       | lisible      | lisible                                            |
| Id opaque et clé publique de messagerie de chacun | oui                                    | oui                       | oui          | oui                                                |
| Date de l'événement, réglages                     | clair                                  | clair                     | clair        | clair                                              |
| Exclusions entre ids                              | clair                                  | non exposées              | il les pose  | non                                                |
| Qui offre à qui (ids)                             | oui, en base                           | seulement sa propre cible | non, jamais  | le Santa sait sa cible ; la cible ignore son Santa |
| Messages                                          | octets chiffrés, id de la cible du fil | non                       | non          | lisible par les deux                               |
| Qui est le Santa d'une cible                      | oui (il sait qui écrit)                | non                       | non          | la cible : non                                     |

## Flux

1. **Création.** Le navigateur génère `Kg`, chiffre les infos de l'événement
   (`usage = evenement`), envoie le chiffré, la date d'événement en clair (pour
   l'effacement) et les réglages (`messagerie`, `maxParticipants`). Le serveur
   rend l'id du groupe et le jeton d'organisateur. Le lien d'invitation est
   `…/#<id du groupe>.<Kg>`.
2. **Inscription.** Chaque membre génère une paire ECDH P-256, chiffre son prénom
   (`prenom`) et son idée facultative (`idee`) avec `Kg`, et envoie ces chiffrés
   avec sa clé publique. Le serveur rend un id opaque (12 octets aléatoires en
   hexadécimal) et un jeton. Les inscriptions ferment au tirage (sauf une place ouverte par l'organisateur, voir « Ajout après le tirage »).
3. **Tirage.** L'organisateur (par son jeton) déclenche le tirage. Le serveur
   tire sur les ids avec `tirer()` du domaine et `crypto.getRandomValues`, en
   respectant les exclusions, une seule fois. Il ne répond que `{"tire": true}`.
   Refaire est une route explicite de l'organisateur (`tirage/refaire`) ; elle
   efface les fils de messages de l'ancien tirage.
4. **Ma cible.** Un participant lit l'id de sa cible avec son jeton, puis
   déchiffre son prénom (donné par l'état du groupe) avec `Kg`.
5. **Messagerie.** Le Santa génère une paire ECDH éphémère et dérive une clé
   AES-GCM (ECDH avec la clé publique de sa cible, puis HKDF-SHA-256). Il joint
   sa clé publique éphémère à son premier message. La cible dérive la même clé
   avec sa clé privée et cette clé publique. Chaque message est chiffré avec des
   données associées qui portent le sens (`santa` ou `cible`), ce qui empêche de
   renvoyer un message dans l'autre sens. La clé éphémère évite que le Santa soit
   reconnu à une clé enregistrée à l'inscription.
6. **Effacement.** Une alarme du Durable Object efface le groupe 30 jours après
   la fin du jour de l'événement, ou 90 jours après la création sans date.
   L'organisateur peut aussi tout effacer (`DELETE`).

## Liens du mode inscription

Trois fragments (après `#`, jamais envoyés au serveur), séparés par des points :

- invitation `g.<groupe>.<Kg>` : ne donne que le droit de s'inscrire ;
- personnel `p.<groupe>.<participant>.<jeton>.<Kg>.<clé privée de messagerie>` :
  tout ce qu'il faut pour retrouver sa page depuis un autre navigateur ;
- organisateur `o.<groupe>.<jeton>.<Kg>`.

Le navigateur garde aussi ces valeurs dans son stockage local. La clé éphémère
du fil « à ma cible » n'existe que dans le navigateur où le Santa a écrit : ouvrir
le lien personnel ailleurs ne rouvre pas ce fil (l'interface le dit).

## Ajout après le tirage (mode inscription)

Quelqu'un arrive une fois le tirage fait : on coupe une flèche A → B en A → nouveau → B. Seul A change
de cible, toutes les autres paires restent. A est prévenu.

- **Qui cède : l'organisateur ne désigne personne.** `POST /groupes/:g/place-tardive`, jeton
  d'organisateur, corps `{ "cede": "moi", "jetonParticipant": "<jeton de son participant>" }`,
  `{ "cede": "hasard" }` ou `{ "cede": null }` (referme la place). Toute autre valeur, et en
  particulier un id de participant, répond `400`. Pourquoi : si l'organisateur choisissait A, il
  pourrait ouvrir la place pour X, s'inscrire lui-même par l'invitation et lire l'ancienne cible de X
  (`GET moi/cible`).
  - **« moi »** : l'organisateur cède sa propre cible. Il le prouve en présentant le jeton du
    participant qu'il est devenu en s'inscrivant (celui que son navigateur garde) ; le serveur en
    retrouve l'empreinte et stocke l'id de ce participant. Pas de jeton valide : `401`. En
    s'inscrivant ensuite il reçoit sa propre ancienne cible, qu'il connaissait déjà.
  - **« hasard »** : le serveur ne choisit rien à l'ouverture (il garde seulement le mot « hasard »).
    Au moment où le retardataire s'inscrit, dans la même séquence synchrone que la transaction, il tire
    A uniformément (`crypto.getRandomValues`) parmi les inscrits de cet instant. A n'est révélé à
    personne : ni dans la réponse, ni dans l'état (qui ne dit que `placeTardive: boolean`), ni à
    l'organisateur. A est prévenu comme dans le cas « moi ».
- **Réponse et refus** : `{ "ok": true }`, rien des paires. `401` (pas l'organisateur, ou jeton de
  participant invalide), `409 pas-tire`, `410 termine` (jour de l'événement passé), `409 complet`. Rouvrir
  change simplement qui cède, tant que personne n'a pris la place. Une seule place à la fois (colonne
  `groupe.place_tardive`, ajoutée aux anciens groupes par `assurerSchema`, comme
  `participants.cible_changee_le` et la table `plancher_fils`).
- **Ce que voit l'organisateur** : `placeTardive: boolean` dans l'état du groupe et dans `ouverture`
  (sans jeton), jamais l'id de A ni aucune cible. L'interface propose « Moi » seulement s'il est inscrit,
  et « Au hasard » toujours : plus aucune liste de prénoms.
- **Ce que l'organisateur peut encore apprendre, franchement** : en s'inscrivant lui-même comme retardataire
  avec « hasard », il reçoit la cible d'un inscrit tiré au hasard, sans savoir de qui elle était (cela peut
  être lui-même). Il ne peut pas viser quelqu'un, mais il apprend ainsi qu'une personne du groupe est la cible
  d'une autre, et il peut renouveler l'opération tant que le groupe n'est pas complet (chaque essai ajoute un
  inscrit, visible de tous, et prévient la personne tirée). C'est le prix de pouvoir ajouter quelqu'un sans
  refaire le tirage.
- **S'inscrire sur la place** : `POST /groupes/:g/participants`, comme avant. Tant qu'aucune place n'est
  ouverte (ou après l'événement), le tirage fait ferme l'inscription comme avant (`409 deja-tire`). Sur une
  place ouverte, dans **une seule transaction** : le nouveau est inséré avec `cible` = l'ancienne cible B de
  A, `A.cible` = le nouveau, `A.cible_changee_le` = maintenant, le fil et les messages rangés sous B sont
  supprimés (le Santa de B change, le nouveau ne peut pas lire l'ancien fil, et B ne doit pas y retrouver
  des messages d'un autre), `place_tardive` est vidée. Rien d'autre n'est supprimé. Les contrôles (place
  encore ouverte, groupe pas complet, A toujours là) sont refaits sans attente juste avant la transaction :
  une seule personne prend la place, la suivante reçoit `409 deja-tire`. Le plafond `maxParticipants`
  s'applique (`409 complet`). Aucune exclusion ne joue : elles ne comptent qu'au tirage, et l'insertion est
  toujours possible. On ne vérifie pas les paires de l'an dernier : un refus en dirait trop sur la cible de A.
- **Numérotation des fils** : à la suppression du fil de B, son dernier numéro est gardé (table
  `plancher_fils`) et le fil suivant repart au-delà. Le compteur « lu » gardé dans le navigateur de B ne peut
  donc pas masquer ses nouveaux messages. Un nouveau tirage remet ces compteurs à zéro.
- **Côté A (client, sans plancher serveur)** : le navigateur de A associe `lus.donne` et la paire
  éphémère du fil « à ma cible » à l'id de la cible pour laquelle ils ont été comptés (`cibleLue`
  dans le stockage local). Quand `/moi/cible` renvoie une autre cible, ils repartent de 0 et d'une
  paire neuve ; le fil « de mon Santa » ne bouge pas. Un ancien stockage sans `cibleLue` est gardé
  tel quel et rempli à la prochaine ouverture. Ainsi le nouveau ne voit jamais le nombre de messages
  de l'ancien fil, et A ne se heurte pas à `409 cle-differente` en écrivant au nouveau.
- **Mail de confirmation du nouveau** (adresse facultative) : il part avant l'insertion ; s'il échoue
  (`502 envoi-impossible`), rien n'a changé et la place reste ouverte. Si la place est prise par un autre
  pendant l'envoi, ce mail est parti pour rien : l'inscription est refusée (`409 deja-tire`) et son lien de
  confirmation ne mène à aucun inscrit (`401`). Accepté : ce cas demande deux inscriptions simultanées.
- **Prévenir A** : `moi.changee: boolean` dans son état (la page affiche un bandeau « ta cible a changé »).
  Si A a une adresse confirmée (et ne s'est pas désinscrit des mails), un mail part après l'insertion, du
  même expéditeur que les rappels, avec le même lien de désinscription et les mêmes en-têtes
  `List-Unsubscribe`. Sans prénom (le serveur ne le connaît pas), sans cible, sans lien personnel. Si
  l'envoi échoue, l'inscription reste faite : le serveur journalise seulement `mail-cible-changee-echec`,
  ni adresse, ni prénom, ni identifiant.
- **Nouveau tirage** (`tirage/refaire`) : place fermée, mentions « cible changée » effacées.
- **Hors périmètre** : les bots Discord et Telegram.

## Rappels par mail (mode inscription)

Un mail 7 jours avant et la veille de l'événement, vers 9 h à Paris, pour ceux qui le demandent et
**confirment leur adresse**, via Resend (domaine vérifié `santa.morain.fr`).

- **Adresse facultative**, saisie par l'inscrit lui-même (à l'inscription, ou plus tard sur sa page
  personnelle), jamais par l'organisateur. Elle est gardée **en clair** dans la base du groupe,
  seulement parce que le serveur doit pouvoir envoyer le mail. Elle n'est jamais renvoyée par l'API
  (l'état dit seulement `rappel` et `rappelEnAttente`).
- **Double opt-in** : à la saisie, un mail de confirmation part (« confirmes-tu les rappels du Secret
  Santa de <prénom> ? ») avec un seul lien `/#c.<groupe>.<participant>.<secret>`. Il ne contient ni
  cible, ni lien personnel, ni lien de groupe. Le prénom, en clair, ne sert qu'à ce mail
  (`prenomMail`, nettoyé, jamais stocké). Tant que l'adresse n'est pas confirmée, aucun rappel ne
  part ; non confirmée, elle est effacée au bout de 48 h (alarme). La page `#c.` ne fait rien à
  l'ouverture, un clic confirme (`POST /groupes/:g/confirmations/:participant/:secret`). Le serveur ne garde que l'empreinte SHA-256 du secret
  (colonne `empreinte_confirmation`, comparée en temps constant) ; les groupes d'avant, qui l'avaient en
  clair, sont convertis au réveil du Durable Object puis la colonne en clair est vidée. Un second clic
  avec le bon secret ne change rien et répond `409 deja-confirme` (« ton adresse est déjà
  confirmée ») ; un faux secret, ou une adresse déjà effacée, reste un `401` neutre.
- **Une adresse par groupe** (index unique sur l'adresse en minuscules) : refus clair `409
mail-deja-utilise`.
- **Plafond global par adresse** : au plus 3 mails de confirmation par adresse et par 24 h, tous
  groupes confondus. Un Durable Object central (`Adresses`) ne garde que des empreintes SHA-256 salées
  (secret Worker `SEL_ADRESSES`, sinon une constante) et l'heure d'envoi, effacées après 24 h.
- **Le mail de rappel ne contient aucun secret** : ni prénom, ni cible, ni lien personnel. Il donne la
  date, renvoie vers le lien personnel que l'inscrit a gardé, et porte un lien de désinscription. Si le
  tirage n'est pas fait, il le dit (« ton organisateur va le lancer »). Aucun `Reply-To`, et la ligne
  « ne réponds pas à ce mail ».
- **Désinscription en un clic** : un secret propre à chaque adresse (`jeton_rappel`, qui ne sert qu'à
  cela), `/#r.<groupe>.<participant>.<secret>` puis `POST /groupes/:g/rappels/:participant/:secret`.
  `List-Unsubscribe` (RFC 8058, un `POST`) pour les messageries. Secrets comparés en temps constant.
- **Alarme du Durable Object** : une seule alarme (`worker/rappels.ts`). Elle sonne au plus proche de :
  prochain rappel (9 h à Paris, heure d'été comprise), expiration d'une adresse non confirmée,
  effacement du groupe. Un envoi raté est retenté une heure plus tard, trois fois au plus. Après le
  dernier rappel (J-1 envoyé ou abandonné), **toutes les adresses sont effacées**, sans attendre J+30.
- **Date modifiée** (`PUT /groupes/:g/evenement`, organisateur) : échéances et alarme recalculées, les
  rappels déjà envoyés pour l'ancienne date se renvoient pour la nouvelle ; date retirée : plus de
  rappel, adresses effacées. Sans date, ou événement trop proche : l'interface n'offre pas le champ et
  le dit, le serveur refuse (`409 sans-rappel`).
- **Limites** : 5 changements d'adresse par minute, par groupe et par adresse IP ; 10 confirmations et
  10 désinscriptions par minute et par adresse IP ; adresse de 254 caractères au plus, sans espace ni
  saut de ligne (pas d'injection d'en-têtes).
- **Aucun envoi réel hors production** : la clé Resend (`RESEND_API_KEY`) est un secret Wrangler. Sans
  elle (local, tests), le client « sans envoi » journalise sans adresse ni texte ; les tests injectent
  un faux client.
- **Ce que Resend et l'opérateur voient** : l'adresse du destinataire, l'heure et le texte du mail. Pas
  de cible. Resend garde ses traces d'envoi 30 jours.

## Chiffrement

- Champs : AES-GCM 256, vecteur de 12 octets neuf à chaque chiffrement, données
  associées `secret-santa/groupe/v1/<usage>`. Un champ chiffré pour un usage ne se
  déchiffre pas pour un autre.
- Messages : clé AES-GCM 256 issue de ECDH P-256 puis HKDF-SHA-256 (info
  `secret-santa/messagerie/v1`), données associées
  `secret-santa/groupe/v1/message/<emetteur>`.
- Jetons : 32 octets de `crypto.getRandomValues`, comparés par empreinte SHA-256
  (le serveur cherche l'empreinte, il ne compare jamais le jeton lui-même).
- Tout vient de WebCrypto. Aucune primitive maison.

## Stockage (un Durable Object SQLite par groupe)

- `groupe` : événement chiffré, date, réglages, empreinte du jeton organisateur,
  date de création, drapeau « tiré », id de celui qui cède sa cible à la prochaine
  personne inscrite après le tirage.
- `participants` : id opaque, empreinte du jeton, prénom chiffré, idée chiffrée,
  clé publique, id de la cible, date d'inscription, date de changement de cible.
- `exclusions` : paires d'ids.
- `fils` : id de la cible, clé publique éphémère du Santa.
- `messages` : id de la cible du fil, numéro dans le fil (1, 2, 3…, propre à chaque
  fil), sens, contenu chiffré, date. Le numéro est propre au fil : une cible ne voit
  pas l'activité des autres fils.

## Limites, dites honnêtement

- **Le serveur connaît le graphe des ids opaques** : « l'id 3 offre à l'id 5 ».
  Il ne connaît pas les prénoms, mais il garde les paires jusqu'à l'effacement.
  L'opérateur du serveur (Alexis) peut lire cette base.
- **Un membre du groupe qui aurait aussi l'accès à la base du serveur** (il a
  `Kg`, il lirait donc les prénoms) pourrait relier les prénoms aux paires. Ce
  recoupement demande les deux accès ; aucun des deux seul ne suffit.
- **Le serveur sait qui écrit dans un fil**, donc il sait qui est le Santa de
  qui. Il ne le dit à personne, mais il le sait. Les métadonnées (heures, tailles,
  nombre de messages) sont visibles de lui.
- **L'organisateur peut forcer des paires** : en posant des exclusions qui ne
  laissent qu'une cible à quelqu'un (`POST exclusions`), puis en refaisant le
  tirage (`tirage/refaire`), il choisit les paires qu'il connaîtra. Il ne lit pas
  les paires existantes. Seul l'organisateur lit les exclusions
  (`GET exclusions`) ; l'état du groupe n'en montre pas le détail aux autres.
- **Les données associées ne lient pas un champ à son participant.** Le serveur
  pourrait échanger deux champs chiffrés (deux prénoms, deux idées) entre des
  participants : même `Kg`, même usage, et l'id du participant est attribué après
  le chiffrement. Il ne peut ni les lire ni en fabriquer, mais il pourrait faire
  croire que Zoé s'appelle Bastien.
- **Métadonnées visibles de l'opérateur.** Horodatages des messages et des
  inscriptions, taille des champs chiffrés, nombre de messages par fil, et les
  journaux d'observabilité de Cloudflare (chemins demandés, ids de groupe et de
  participant, horaires, codes de réponse). Jamais les contenus, ni les jetons
  (ils voyagent dans un en-tête que le Worker ne journalise pas).
- **Perdre son jeton** ou sa clé privée de messagerie, c'est perdre l'accès : le
  serveur ne sait pas les refaire. Un fil dont le Santa a perdu sa clé éphémère
  ne se lit plus.
- **Ce n'est pas anonyme face au réseau** : l'adresse IP d'un visiteur est vue
  par Cloudflare, comme pour tout site.
- **Un bot ou un mail de rappel** (étapes suivantes) verrait des prénoms en
  clair : ce sera dit au moment de les activer.

## Lien perdu

Le serveur ne sait pas refaire un jeton : il n'en garde que l'empreinte. Avant le
tirage, quelqu'un qui a perdu son lien est retiré par l'organisateur
(`DELETE /groupes/:g/participants/:id`, avec ses exclusions), puis se réinscrit
avec le lien d'invitation et reçoit un nouveau jeton. Il peut aussi se
désinscrire lui-même (`DELETE /groupes/:g/moi`) tant qu'il a son lien. Après le
tirage, le retrait est refusé (409 `deja-tire`) : il casserait les paires. Il
faut alors que l'organisateur refasse le tirage (`tirage/refaire`) après avoir
convenu de la situation avec le groupe.

**Organisateur qui perd son lien.** Il n'y a aucune récupération côté serveur, et c'est
voulu : le serveur n'a que l'empreinte du jeton d'organisateur, aucun moyen de le prouver
autrement (pas de compte, pas d'adresse mail). Sans ce lien, personne ne peut lancer le
tirage, poser d'exclusions, retirer un inscrit ni effacer le groupe ; les inscrits gardent
leurs pages. L'interface le dit à la création et sur le tableau de bord. Le groupe est de
toute façon effacé 30 jours après l'événement.

## Liens courts du mode « J'écris les prénoms »

Le mode sans inscription garde son tirage dans le navigateur de l'organisateur. Ses liens
étaient longs (217 caractères pour un groupe simple, plus de 400 avec note et idée) parce
qu'ils contenaient toute la mission chiffrée. Ils deviennent courts : le texte chiffré est gardé
par le serveur, la clé reste dans le lien.

- **Chiffrement** : inchangé dans son principe. Chaque mission est chiffrée dans le navigateur
  en AES-GCM 128 bits, avec une clé neuve par lien (`src/crypto/lienChiffre.ts`). Le contexte
  authentifié est propre aux liens courts (`secret-santa/lien-court/v2`) : un texte de lien
  « #1. » ne se déchiffre pas comme un lien court, ni l'inverse.
- **Remplissage** : avant chiffrement, le clair d'un lien court est complété d'espaces à un palier
  fixe (256, 512, 1024, 2048 ou 4096 octets). Le serveur ne lit donc pas la longueur des prénoms
  ou des notes dans la taille des textes : une mission typique fait 256 octets de clair, soit
  284 octets chiffrés (379 caractères). Les espaces en fin de JSON sont ignorés au
  déchiffrement : un texte non rempli reste lisible, et les liens longs `#1.`, où la clé voyage
  avec le texte et où le remplissage ne protégerait rien, ne sont pas remplis.
- **Rangs mélangés** : l'ordre de publication est tiré avec `crypto.getRandomValues`
  (Fisher-Yates) : le rang d'un lien ne suit pas l'ordre de la liste des participants.
- **Lien** : `#2.<id, 8 caractères><rang en base 36, 1 à 2 caractères>.<clé, 22 caractères>`, soit
  environ 75 caractères avec `https://alexis.morain.fr/secretsanta/`. Le fragment ne part jamais
  au serveur.
- **Publication** : après le tirage, `POST /secretsanta/api/tirages` envoie en une requête la liste
  des textes chiffrés (1 à 100 missions de 4 Ko de clair rempli au plus, soit 4124 octets chiffrés,
  corps de 600 Ko au plus), et la date
  d'événement si elle est valable. Réponse : `{ id, jetonSuppression }`. Un Durable Object par
  tirage (`Tirage`, stockage SQLite) garde `missions(rang, contenu)` et l'empreinte SHA-256 du
  jeton de suppression, comparée en temps constant (`crypto.subtle.timingSafeEqual`). L'id fait 48 bits aléatoires : un texte chiffré sans sa clé est inutile,
  deviner un id ne donne que des textes illisibles, et les lectures sont limitées par adresse.
- **Ouverture** : `GET /secretsanta/api/tirages/:id/:rang` rend le texte chiffré, déchiffré dans
  le navigateur avec la clé du fragment. Un id ou un rang inconnu répond 404 sans rien écrire.
- **Ajout après le tirage** : `POST /secretsanta/api/tirages/:id/ajout`, jeton de suppression en
  `Authorization: Bearer` (le même que pour l'effacement), corps `{ rang, remplace, nouvelle }` : le
  texte chiffré du rang `rang` est remplacé par `remplace`, `nouvelle` est rangé au rang suivant
  (max + 1), rendu dans la réponse `{ rang }`. Les deux textes ont la forme d'une mission (4 Ko de
  clair rempli au plus). Le lien court de celui qui cède ne change pas : le navigateur re-chiffre sa
  nouvelle mission avec la clé lue dans son lien, au même rang (vecteur neuf, même palier de
  remplissage). Le serveur ne reçoit toujours que des textes chiffrés et un rang : il ne sait pas
  qui cède, ni qui arrive. Tout ou rien (une transaction). Ordre réel des contrôles : forme de l'id
  (404), limiteur, forme du jeton (401), corps (400 : champs en trop ou manquants, rang hors
  0 à 1295, textes mal formés), puis dans le Durable Object : tirage inconnu (404), jeton comparé
  en temps constant (401), rang inconnu (404), plafond (409 `complet`). Un mauvais jeton avec un
  corps invalide répond donc 400, pas 401. Au plus 100 + 10 missions par tirage : 10 places tardives
  au plus, et le rang reste sous 1296 (deux caractères en base 36). Limite de débit : un compteur
  propre à l'ajout (clé `ajout:<adresse>`, sur le même binding que l'effacement) avec le même
  plafond que l'effacement, par adresse, même avec un mauvais
  jeton. Dans le navigateur, si l'appel échoue (injoignable, refusé, tirage effacé), le groupe de
  l'organisateur n'est pas modifié. Sans serveur (liens longs `#1.`), les deux liens sont refaits
  localement et l'ancien lien de celui qui cède montrerait encore son ancienne cible : il reçoit un lien neuf
  (badge « à prévenir » sur sa carte). Un champ optionnel `changee: true` dans la mission de celui qui
  cède fait afficher un bandeau à l'ouverture ; les anciennes versions l'ignorent.
- **Effacement** : l'alarme est posée avant de répondre (si elle ne peut pas l'être, la création
  échoue et rien n'est gardé). Alarme du Durable Object 30 jours après la fin du jour de l'événement, ou
  90 jours après la création sans date. `DELETE /secretsanta/api/tirages/:id` avec le jeton de
  suppression (`Authorization: Bearer`) efface tout de suite. Un nouveau tirage, « Refaire le
  tirage » ou « Effacer ce groupe » supprime l'ancien tirage du serveur ; l'organisateur garde
  l'id et le jeton dans son navigateur avec le groupe.
- **Repli sans perte** : si la publication échoue (hors ligne, serveur en panne, limite de
  débit), l'organisateur garde les liens longs `#1.`, qui contiennent tout et marchent sans
  serveur, avec un message court. Les liens `#1.` et les anciens liens Base64 restent lisibles
  pour toujours.
- **Délais** : l'organisateur n'attend pas plus de 8 s la publication (puis liens longs), la
  suppression est lancée sans faire attendre l'écran (8 s), et l'ouverture d'un lien n'attend pas
  plus de 10 s (puis « serveur injoignable » avec « Réessayer »).
- **Causes du repli** : serveur injoignable, occupé, ou délai dépassé → repli et message « serveur
  injoignable ou occupé » ; refus du serveur (4xx) → repli aussi, message « le serveur a refusé ce
  tirage » ; échec du chiffrement dans le navigateur → message d'erreur, pas de tirage.
- **Effacement raté** : si la suppression au moment de refaire ou d'effacer échoue, l'interface dit
  que le tirage sera effacé automatiquement à telle date (celle de l'alarme).
- **Débit** : 10 publications par minute et par adresse, 10 suppressions par minute et par adresse
  (même avec un mauvais jeton), 60 lectures par minute et par adresse.

**Ce qui part au serveur** : les textes chiffrés (illisibles sans les liens), la date d'effacement,
et, sans qu'on l'envoie, le nombre de participants et les horaires des requêtes (et les journaux
d'observabilité de Cloudflare : chemins, id de tirage, rang, horaires). **Ce qui n'y part jamais** :
les prénoms, les clés, les paires, le lieu, le budget, les notes. Le mode soirée n'envoie rien de plus ;
le tirage, lui, est publié dès qu'il est fait, même si l'organisateur finit par n'utiliser que le
mode soirée.

**Limites, dites honnêtement** : l'organisateur détient toutes les clés (il les a produites) et
peut donc ouvrir tous les liens, comme avant. Le serveur peut refuser ou supprimer un texte,
ce qui rend un lien « expiré », mais il ne peut ni le lire, ni en fabriquer un, ni échanger deux
textes (chaque clé n'ouvre que le sien). Sa propre base ne dévoile ni prénom ni paire.

## Anti-robots (Turnstile)

- Quatre actions exigent un jeton Turnstile, dans l'en-tête `X-Turnstile` : `POST /groupes`,
  `POST /groupes/:g/participants`, `PUT /groupes/:g/moi/mail` (qui envoie un mail de confirmation) et
  `POST /tirages`. Le Worker le valide par siteverify
  (`https://challenges.cloudflare.com/turnstile/v0/siteverify`) avec le secret `TURNSTILE_SECRET` et
  l'adresse IP du visiteur (`remoteip`). Jeton absent ou refusé : `403 verification-echouee`.
  Cloudflare injoignable : `503 verification-indisponible`. Secret absent : 500 générique, jamais un
  accès libre. La limitation de débit passe avant, la vérification avant toute lecture du corps.
- Lire, se désinscrire, confirmer, tirer, écrire un message : aucun jeton.
- Le navigateur obtient la clé publique du widget par `GET /api/config` (une variable du Worker, qui
  change en dev sans reconstruire le site). Le script `api.js` n'est chargé qu'à l'affichage d'un
  formulaire qui l'exige, ou au moment de publier un tirage ; jamais à l'accueil ni à l'ouverture d'un
  lien. Pour un tirage, un échec de Turnstile (script bloqué, délai de 8 s, refus) ne bloque rien :
  les liens longs `#1.` prennent le relais, comme quand le serveur est injoignable. Les autres actions
  affichent un message clair et gardent leur bouton inactif.
- CSP : seules les directives `script-src`, `frame-src` et `connect-src` s'ouvrent, et seulement à
  `https://challenges.cloudflare.com` (`config/_headers`, vérifié par `outils/enTetes.test.ts`).
- Le sel des empreintes d'adresses (`SEL_ADRESSES`) est un secret obligatoire, sans valeur de repli.
- Le journal d'erreur interne ne contient aucun détail de l'erreur.

## Bots Telegram et Discord

Un bot est un serveur : ici, **rien n'est chiffré** et le serveur voit prénoms et paires en clair. C'est
la seule partie de l'appli où c'est vrai, et la page « Avec Telegram ou Discord » comme la page
confidentialité le disent.

- **Une partie = un Durable Object `Partie`** (nom : plateforme, salon, identifiant de 8 caractères).
  Il garde l'organisateur, le budget, la date, la langue du message public, le sujet (topic) Telegram,
  les inscrits (identifiant de la plateforme, prénom, langue), les paires, qui a reçu son message privé et,
  sinon, pourquoi (`ferme` ou `erreur`). Alarme : 30 jours après la fin du jour de l'événement (comme le
  reste du site), ou 60 jours après la création sans date ; une partie annulée perd ses inscrits tout de
  suite. Aucun journal avec des prénoms.
- **Droits** : celui qui a lancé, ou un administrateur du salon, tire, annule et renvoie. Telegram :
  `getChatMember` (creator ou administrator). Discord : ADMINISTRATOR, MANAGE_GUILD ou MANAGE_MESSAGES dans
  les permissions de l'interaction.
- **Tirage** : `src/domain/tirage.ts` sans exclusions, 3 participants au moins, 50 au plus. L'état
  renvoyé au salon ne contient jamais une paire.
- **Noms** : prénom ; en cas d'homonyme, prénom et initiale du nom, puis prénom et @pseudo ; sans prénom,
  @pseudo ; sans rien, « Participant n ». « (2) » seulement si toutes les formes sont prises.
- **Garde central** (`GardeBots`) : déduplique les mises à jour Telegram sur `update_id` (3 jours) et
  limite à 5 parties par heure et par utilisateur (clé `tg:<id>` ou `dc:<id>`).
- **Répondre vite** : le webhook Telegram répond 200 tout de suite et travaille après (`waitUntil`).
  Discord coupe l'attente à 3 s : un appui sur « Tirer » ou « Renvoyer » est acquitté (type 6), les
  messages privés partent ensuite, puis le message du salon est mis à jour par le webhook de suivi
  (`PATCH /webhooks/<application>/<jeton>/messages/@original`).
- **Telegram** : `POST /secretsanta/api/telegram`. L'en-tête `X-Telegram-Bot-Api-Secret-Token` (posé par
  `setWebhook`, secret `TELEGRAM_WEBHOOK_SECRET`) est comparé en temps constant : 401 sinon. Les boutons
  portent `ss:<partie>:<action>` (`j` participe, `q` se retire, `t` tire, `a` annule, `r` renvoie). Avant de
  tirer, `sendChatAction` vers chaque inscrit (cinq à la fois) distingue 403 (jamais ouvert) de 429 (réessayer,
  personne n'est accusé) ; le salon reçoit un seul message d'avis, édité à chaque appui, avec
  `https://t.me/<bot>?start=<charge>` (la charge porte l'identifiant de la partie et du salon). `/start
<charge>` ne confirme que si la partie existe et est ouverte ; `/help` et `/start` donnent l'aide.
- **Discord** : `POST /secretsanta/api/discord`. L'horodatage doit dater de moins de 5 minutes (rejeu), puis
  la signature Ed25519 de `horodatage + corps brut` est vérifiée avec `DISCORD_PUBLIC_KEY` avant toute
  lecture (401 sinon) ; PING répondu. La réponse à l'interaction est le message public (type 4, puis 7 ou 6) ; `allowed_mentions` coupe toute mention, et les prénoms sont neutralisés (markdown, `<@…>`,
  `<#…>`, `[texte](url)`), de même que le nom du lanceur dans les messages éphémères. Pas de message privé
  de test à l'inscription : l'envoi est tenté au tirage, un échec est nommé avec sa raison.
- **Messages privés** : « Tu offres un cadeau à X » avec budget, date et lien du site, dans la langue du
  client de chacun. Si certains ne partent pas, le message public les nomme (prénom et raison) et dit quoi
  faire ; « Renvoyer les messages » les renvoie sans refaire le tirage.
- **Langue** : le message public suit la langue demandée au lancement (`fr` ou `en` dans la commande, option
  `langue` sur Discord), sinon celle du lanceur ; boutons, refus et messages privés suivent chacun.
- **Sans secrets** : 503 `bot-non-configure`. `GET /api/config` donne `telegram` (nom du bot) et `discord`
  (identifiant d'application) quand les variables existent, sinon `null`.
- **Clients injectables** (`worker/bots/clients.ts`) : aucun test ne fait de vraie requête.

## Garde-fous de l'API

- Corps JSON limité à 16 Ko (180 Ko pour la seule liste d'exclusions), champs
  vérifiés un par un, clés inconnues refusées.
- 50 participants au plus, au plus n × (n - 1) exclusions, 200 messages par fil.
- Exclusions, tirage et nouveau tirage refusés (410) une fois l'événement passé,
  comme la modification des idées.
- Limitation de débit (binding Workers, fenêtre de 60 s, réponse 429 avec
  `Retry-After`) : 10 créations de groupe par adresse, 20 inscriptions et 30
  messages par groupe et par adresse.
- Pas de CORS ; jeton dans l'en-tête `Authorization: Bearer`, jamais de cookie.
- Réponses sans cache (`Cache-Control: no-store`).
- `GET /groupes/:g/ouverture` répond sans jeton `{tire, complet}` (rien d'autre) : celui qui ouvre
  une invitation en retard le sait avant de remplir le formulaire. L'id du groupe est de toute façon
  un secret de 128 bits.
- Sonder un id de groupe inconnu n'écrit rien dans le stockage.
