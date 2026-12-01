# PauseDéj — J3 matin (architecture en classes du J2)

État cible de fin de matinée, avant le TP autonome. Ce projet repart du véritable `nodejs_j2_final.zip` et reprend les fonctionnalités de la base J3 de référence. Aucun endpoint de changement de statut ni de file de préparation du TP n'est implémenté.

## Installation

Ouvrir **ce dossier** (`pausedej-api`, qui contient `package.json`) dans VS Code. Utiliser une version de Node compatible avec les dépendances du J2 (versions conservées ; Node 24 recommandé).

PowerShell :
```powershell
npm install
Copy-Item .env.example .env
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```
Linux/macOS :
```bash
npm install
cp .env.example .env
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```
Copier la valeur générée dans `JWT_SECRET` de `.env`. Puis, dans les deux terminaux :
```sh
npm run db:init
npm run dev
```
Tester `GET http://localhost:3002/health`. Le fichier `requests.http` fournit les requêtes de démonstration (extension REST Client). Utiliser une copie locale du fichier pour coller les jetons, par exemple `requests.local.http`, ignorée par Git.

Pour conserver les données J2, arrêter le serveur, sauvegarder la base puis copier celle-ci à l'emplacement `DB_PATH` de la nouvelle copie. `npm run db:init` ajoute `commandes.user_id` sans effacer les commandes. Les anciennes commandes restent sans propriétaire (NULL), accessibles au personnel uniquement. Le CHECK des rôles concerne les nouvelles bases ; les rôles existants sont contrôlés par AuthService lors de l'authentification.

## Comptes de démonstration

Inscrire Alice et Bob par les routes publiques. Créer le personnel dans un second terminal, jamais via une inscription publique. Les identifiants ci-dessous sont exclusivement fictifs.

PowerShell :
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
Linux/macOS :
```bash
STAFF_EMAIL=employe@example.test STAFF_PASSWORD='MotDePasseDemo2026!' STAFF_ROLE=employe npm run staff:create
STAFF_EMAIL=admin@example.test STAFF_PASSWORD='MotDePasseDemo2026!' STAFF_ROLE=admin npm run staff:create
```
Sans `STAFF_ROLE`, le script crée un employé. Utiliser d'autres mots de passe hors démonstration. La connexion renvoie un JWT d'une heure ; le middleware vérifie le jeton et le service recharge le compte en base.

## Architecture et changements

- `app.js` démarre le serveur ; `server.js` construit et exporte l'application Express sans écoute automatique. `NODE_ENV=test` permet aussi d'importer `app.js` sans démarrer le serveur.
- Les routeurs `plats.js` et `commandes.js` conservent leurs instanciations et leurs injections par constructeur. `composition/auth.js` rassemble les instances partagées de `UsersRepo`, `AuthService` et `AuthMiddleware` ; `routes/auth.js` injecte le service dans `AuthController`.
- `controllers/` : classes, méthodes fléchées et gestion HTTP. Le contrôleur de commandes transmet `req.user.id` et non un ID du corps.
- `services/` : validation, règles métier, JWT/bcrypt dans `AuthService`, transaction injectée dans `CommandesService`. Pas de SQL dans les services.
- `repos/` : `CommandeRepo`, `PlatsRepo`, `UsersRepo` ; SQL paramétré. La décrémentation du stock, reprise de la référence J3, appartient à `PlatsRepo` et s'effectue dans la transaction de commande. Un échec annule aussi les décréments précédents.
- `enums/` : `StatutCommande` conservé, `Role` ajouté.
- Corrections J2 annexes : `journal_mode` (faute de frappe), retour après JSON invalide, validation du prix en centimes, suppression des logs de débogage. Limite JSON de 32 Kio comme dans le J3 initial.

## Routes

| Méthode | Route | Autorisation |
|---|---|---|
| GET | /health | Public |
| POST | /api/auth/register | Public (rôle étudiant imposé) |
| POST | /api/auth/login | Public |
| GET | /api/plats et /api/plats/:id | Public |
| POST | /api/plats | Admin |
| GET | /api/commandes/miennes | Authentifié, ses commandes |
| GET | /api/commandes | Employé ou admin |
| POST | /api/commandes | Étudiant |
| GET | /api/commandes/:id | Propriétaire ou personnel |

## Tests du matin

`npm test` lance les tests du service commandes (SQLite réelle) et la recette HTTP d'authentification. Les tests emploient des bases temporaires distinctes et un port libre ; ils n'altèrent pas la base de travail. `node --test tests/commandes.test.js` lance uniquement la partie commandes.

État de vérification lors de la préparation de cette archive : syntaxe JavaScript vérifiée ; initialisation SQLite et trois tests du service commandes exécutés avec succès. Les dépendances bcryptjs et jsonwebtoken n'ont pas pu être installées dans l'environnement de préparation (registre npm inaccessible) : la recette HTTP reste à exécuter après `npm install`. Le verrou npm du J2 a été retiré car les dépendances ont changé ; `npm install` recréera `package-lock.json`. Les limites de sécurité de l'exemple pédagogique demeurent (HTTPS, limitation de débit, rotation/révocation des jetons, etc.).
