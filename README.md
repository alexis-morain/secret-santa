# Secret Santa

Tirage au sort Secret Santa en ligne, sans compte. Soit sans serveur, soit avec une inscription de chacun par lien (données chiffrées). L'organisateur saisit le groupe, l'appli tire au sort et donne à chacun un lien qui ne montre que sa cible.

En ligne : https://alexis.morain.fr/secretsanta/

## Ce que fait l'appli

- Tirage où personne ne se tire soi-même et où chaque attribution possible a la même chance de sortir.
- Exclusions : « Alice ne tire pas Bob », ou un couple dans les deux sens. Si les exclusions rendent le tirage impossible, l'appli le dit avant le tirage et nomme qui bloque.
- Un lien chiffré par participant, à envoyer par le partage du téléphone, WhatsApp, SMS, mail ou copie. Une case « Envoyé » suit qui a reçu son lien.
- Mode soirée : tout le monde autour d'un téléphone, chacun touche son prénom, voit sa cible, la cache et passe au suivant.
- Le groupe et le tirage restent dans le navigateur de l'organisateur : un rechargement ne perd rien. Un bouton efface tout.
- D'une année sur l'autre : « Garder ce groupe pour l'an prochain » télécharge un fichier (prénoms, exclusions, paires tirées). L'année suivante, on le reprend et on coche « Pas la même personne que les années passées ».
- En français et en anglais (`/secretsanta/en/`), selon le navigateur ou au choix.

## Comment le secret est gardé

Il n'y a pas de serveur d'application : la page est un site statique, tout se passe dans le navigateur.

Chaque lien a la forme `https://alexis.morain.fr/secretsanta/#1.<clé>.<données chiffrées>`. Les données (donneur, cible, date, lieu, budget, notes) sont chiffrées en AES-GCM par WebCrypto, avec une clé neuve pour chaque lien. Tout est après le `#` : le navigateur n'envoie jamais cette partie au serveur, et les aperçus de lien des messageries ne la voient pas. Un lien modifié est rejeté.

La page ne charge rien d'ailleurs : polices hébergées avec le site, aucun script tiers, aucune mesure d'audience. Les en-têtes (`config/_headers`) imposent une CSP stricte (`default-src 'none'`, scripts, styles et requêtes réseau vers le site seulement), `Referrer-Policy: no-referrer`, et interdisent d'afficher l'appli dans une autre page. Les dépendances livrées sont auditées à chaque passage de la CI.

Limite assumée : l'organisateur a tous les liens entre les mains, il peut donc ouvrir ceux des autres. L'appli ne lui montre jamais les paires en clair, mais elle ne peut pas l'empêcher de tricher. Un tirage où personne, organisateur compris, ne peut voir les paires demande un serveur.

Le fichier « pour l'an prochain » ne contient ni les liens ni les paires en clair : chaque paire y est une empreinte SHA-256 salée. Elle évite de lire qui a offert à qui d'un coup d'œil, sans être un secret fort : avec la liste des prénoms, on retrouve les paires en essayant toutes les combinaisons.

Les liens de la première version (`?data=...`, décembre 2025) n'étaient qu'encodés en Base64, lisibles par n'importe qui. Ils restent lisibles par cette version.

## Le tirage

Une permutation est tirée par Fisher-Yates avec `crypto.getRandomValues`, puis rejetée si quelqu'un se tire lui-même ou si une exclusion est violée. On recommence jusqu'à une permutation valide : chaque attribution valide a donc exactement la même probabilité. Si les exclusions sont si serrées que le rejet n'aboutit pas, un appariement biparti donne une attribution valide (sans garantie d'uniformité dans ce cas rare).

Le moteur (`src/domain/tirage.ts`) est une fonction pure. Il est testé par propriétés avec fast-check sur des milliers de groupes, et sa distribution est vérifiée par un test du khi-deux.

## Développer

```sh
npm ci
npm run dev          # http://localhost:5173/secretsanta/
npm test             # tests unitaires et de composants (Vitest)
npm run typecheck
npm run lint
npm run build        # dist/secretsanta/
```

Déploiement : Cloudflare Workers (assets statiques), `npm run deploy`. La configuration est dans `wrangler.jsonc`.

## Structure

- `src/domain/` : règles pures (tirage, exclusions, noms, hasard), sans dépendance à l'interface.
- `src/crypto/` : liens chiffrés et lecture des anciens liens Base64.
- `src/features/` : écrans (organisateur, révélation, mode soirée) et composants communs.
- `src/i18n/` : formats propres à la langue (dates).

## Licence

MIT. Projet d'[Alexis Morain](https://www.linkedin.com/in/alexis-morain/).
