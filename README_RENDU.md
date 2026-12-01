# PauseDéj — TP J3 : statut des commandes et file de préparation

Rendu de **Anouar Omari** — NodeJS B3, J3 (TP autonome).

Deux fonctionnalités ajoutées à l'API existante, sans toucher à l'architecture orientée objet (classes, injection par constructeur, méthodes fléchées, repositories SQL paramétrés, `HttpError`, enum `StatutCommande`) :

- **A** — `PATCH /api/commandes/:id/statut` : faire avancer une commande selon un workflow strict.
- **B** — `GET /api/commandes/a-preparer` : la file de préparation du personnel.

## Installation

Ouvrir le dossier `pausedej-api` (celui qui contient `package.json`). Node 22 ou plus (Node 24 recommandé).

PowerShell :
```powershell
npm install
Copy-Item .env.example .env
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```
Linux / macOS :
```bash
npm install
cp .env.example .env
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```
Copier la valeur générée dans `JWT_SECRET` du fichier `.env`, puis :
```sh
npm run db:init
npm run dev
```
Test rapide : `GET http://localhost:3002/health`.

> `package-lock.json` n'est volontairement pas livré (comme dans la base fournie) : `npm install` le recrée. Avec un verrou existant, npm peut tenter de recompiler `better-sqlite3` au lieu d'utiliser son binaire précompilé ; en cas d'erreur `node-gyp` lors d'une réinstallation, supprimer `package-lock.json` et `node_modules`, puis relancer `npm install`.

### Comptes de démonstration

Les étudiants s'inscrivent par `POST /api/auth/register`. Le personnel se crée par script, dans un second terminal, jamais par l'inscription publique (identifiants fictifs) :

```powershell
$env:STAFF_EMAIL = "employe@example.test"
$env:STAFF_PASSWORD = "MotDePasseDemo2026!"
$env:STAFF_ROLE = "employe"
npm run staff:create
$env:STAFF_EMAIL = "admin@example.test"
$env:STAFF_ROLE = "admin"
npm run staff:create
Remove-Item Env:STAFF_EMAIL, Env:STAFF_PASSWORD, Env:STAFF_ROLE
```
```bash
STAFF_EMAIL=employe@example.test STAFF_PASSWORD='MotDePasseDemo2026!' STAFF_ROLE=employe npm run staff:create
STAFF_EMAIL=admin@example.test STAFF_PASSWORD='MotDePasseDemo2026!' STAFF_ROLE=admin npm run staff:create
```

### Requêtes et tests

- `requests_TP.http` (extension REST Client) : succès, erreurs 401 / 403 / 400 / 404 / 409 et vérification de la file. Il ne contient aucun vrai jeton : en faire une copie locale (`requests_TP.local.http`) avant d'y coller les jetons.
- `npm test` lance toute la suite (19 tests). Chaque fichier de test crée sa **propre base SQLite temporaire** et écoute sur un port libre : la base de travail n'est jamais touchée.

## Routes ajoutées

| Méthode | Route | Autorisation | Réponses |
|---|---|---|---|
| PATCH | `/api/commandes/:id/statut` | Employé ou admin | 200 commande mise à jour · 400 · 401 · 403 · 404 · 409 |
| GET | `/api/commandes/a-preparer` | Employé ou admin | 200 liste (éventuellement `[]`) · 401 · 403 |

Workflow : `en_attente → en_preparation → prete → livree`. Aucun saut, aucun retour arrière, aucune répétition ; `livree` est terminal ; `annulee` n'est pas une cible autorisée.

| Situation | HTTP |
|---|---|
| Sans jeton ou jeton invalide | 401 |
| Étudiant connecté | 403 |
| Identifiant invalide, statut absent, de mauvais type, inconnu ou `annulee` | 400 |
| Commande inconnue (données valides) | 404 |
| Transition interdite ou modification concurrente | 409 |
| Transition acceptée et écrite en SQLite | 200 |

## Fichiers modifiés ou ajoutés

| Fichier | Rôle |
|---|---|
| `src/repos/CommandeRepo.js` | `getAllByStatuts` (file, tri `id ASC`) et `updateStatut` (UPDATE conditionnel) |
| `src/services/CommandesService.js` | table `TRANSITIONS`, `updateStatut` (règle de transition) et `getAPreparer` |
| `src/controllers/CommandesController.js` | `updateStatut` et `getAPreparer` (HTTP uniquement) |
| `src/routes/commandes.js` | les deux routes, avec leurs droits (`requireRole`) |
| `tests/helpers/application.js` | démarrage de l'API sur base temporaire pour les tests |
| `tests/statut-http.test.js` | tests de la fonctionnalité A |
| `tests/file-preparation.test.js` | tests de la fonctionnalité B |
| `requests_TP.http`, `README_RENDU.md` | requêtes commentées et ce document |

## Choix techniques

- **Répartition des responsabilités.** Les *routes* portent les droits (`requireAuth` sur tout le routeur, puis `requireRole(EMPLOYE, ADMIN)`). Le *controller* ne fait que du HTTP. Le *service* porte la règle de transition et la validation. Le *repository* ne contient que du SQL paramétré.
- **Règle de transition en données.** Une table `TRANSITIONS` associe chaque statut à son **unique** successeur. Un statut absent de la table (`livree`, `annulee`) n'a aucune transition possible : c'est ce qui rend `livree` terminal sans code supplémentaire. L'enum `StatutCommande` n'est pas modifié.
- **400 contre 409.** `annulee` et les valeurs inconnues sont refusées en **400** (statut non autorisé). `en_attente` reste une valeur connue : le demander est une transition (répétition ou retour arrière) refusée en **409**.
- **Ordre des contrôles** : droits (401 / 403, par les middlewares) → identifiant et statut (400) → existence (404) → transition (409).
- **Concurrence.** La lecture du statut, le contrôle et l'écriture se font dans la même transaction (`transaction()` existante, verrou d'écriture immédiat). L'`UPDATE ... WHERE id = ? AND statut = ?` vérifie en plus que le statut n'a pas bougé : s'il n'y a aucune ligne modifiée, la réponse est **409**. Le comportement du stock n'est pas touché.
- **Pas d'usurpation.** Le service lit uniquement `body.statut` : un `userId`, un `role` ou un `total` envoyés dans le corps sont ignorés, et la commande garde son propriétaire. Le rôle vient toujours de la base, relu à chaque requête par `AuthService`.
- **Erreurs sûres.** Les erreurs passent par `HttpError` et l'`errorHandler` central. Le message 409 ne cite que des statuts de la liste blanche, jamais du texte reçu tel quel.
- **Ordre des routes.** `/a-preparer` est déclarée **avant** `/:id`, sinon Express la prendrait pour un identifiant.
- **File de préparation.** Le tri est fait par SQL (`ORDER BY id ASC`) et chaque commande est reconstruite par `getOneById`, donc le JSON est identique aux autres routes. Pour la liste de statuts, seuls des `?` sont assemblés dans la requête ; les valeurs sont des paramètres liés.
- **Anciennes commandes.** Les commandes sans propriétaire (`user_id` NULL) restent invisibles aux étudiants (404 sur `/:id`, absentes de `/miennes`) mais apparaissent dans la file du personnel.

## Difficultés rencontrées

- Placer `/a-preparer` avant `/:id`, et tester qu'elle n'est pas prise pour un identifiant (sinon réponse 400 « Identifiant invalide »).
- Départager 400 et 409 : `annulee` appartient à l'enum mais n'est pas une cible autorisée, alors que `en_attente` est une cible connue mais interdite par le workflow.
- Rendre la lecture, le contrôle et l'écriture atomiques sans réécrire l'architecture, en réutilisant la transaction existante.
- Écrire des tests qui ne dépendent pas de la base de travail : l'environnement (`DB_PATH`, `JWT_SECRET`) doit être fixé **avant** l'import de l'application, d'où les imports dynamiques.

## Limites

- Les commandes de la file sont relues une par une (`getOneById`), comme dans le reste du projet : correct, mais pas optimisé pour de gros volumes.
- Le statut `annulee` existe dans l'enum mais aucune route ne permet d'annuler une commande.
- Pas d'historique des changements de statut (qui, quand) : seule la valeur courante est stockée.
- Aucune restitution de stock : `annulee` n'étant pas gérée, une commande abandonnée ne remet pas ses plats en stock (le comportement du stock n'a volontairement pas été modifié).
- Les limites de sécurité de l'exemple pédagogique demeurent (HTTPS, limitation de débit, révocation des jetons).
- Les cas de vraie concurrence entre deux processus ne sont testés qu'au niveau du repository (l'`UPDATE` conditionnel renvoie `false`) : le serveur étant monoprocessus, deux requêtes HTTP ne s'entrelacent pas sur une même connexion.

