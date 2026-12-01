// Fonctionnalité A : PATCH /api/commandes/:id/statut
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import Database from "better-sqlite3";
import { demarrerApplication } from "./helpers/application.js";

let app;
let alice;
let bob;
let tokenEmploye;
let tokenAdmin;
let CommandeRepo;

before(async () => {
  app = await demarrerApplication();
  // Import dynamique : l'environnement de test doit exister avant de charger le repo.
  ({ CommandeRepo } = await import("../src/repos/CommandeRepo.js"));

  alice = await app.creerEtudiant("alice@example.test");
  bob = await app.creerEtudiant("bob@example.test");
  tokenEmploye = await app.login("employe@example.test");
  tokenAdmin = await app.login("admin@example.test");
});

after(async () => {
  await app.fermer();
});

// Relit le statut directement dans le fichier SQLite, avec une connexion indépendante de l'API.
function statutEnBase(id) {
  const lecture = new Database(app.dbPath, { readonly: true });
  try {
    return lecture.prepare("SELECT statut FROM commandes WHERE id = ?").get(id)?.statut;
  } finally {
    lecture.close();
  }
}

test("Transition normale : en_attente → en_preparation renvoie 200 et la commande mise à jour", async () => {
  const commande = await app.creerCommande(alice.token);
  assert.equal(commande.statut, "en_attente");

  const res = await app.patchStatut(commande.id, "en_preparation", tokenEmploye);

  assert.equal(res.status, 200);
  assert.equal(res.data.id, commande.id);
  assert.equal(res.data.statut, "en_preparation");
  // Même format que les autres routes : propriétaire, total et lignes sont conservés.
  assert.equal(res.data.userId, alice.id);
  assert.equal(res.data.total, commande.total);
  assert.deepEqual(res.data.lignes, commande.lignes);
});

test("Saut interdit : en_attente → prete renvoie 409 et le statut ne change pas", async () => {
  const commande = await app.creerCommande(alice.token);

  const res = await app.patchStatut(commande.id, "prete", tokenEmploye);

  assert.equal(res.status, 409);
  assert.equal(statutEnBase(commande.id), "en_attente");
});

test("Étudiant interdit : 403 pour un étudiant, 401 sans jeton ou avec un jeton invalide, statut inchangé", async () => {
  const commande = await app.creerCommande(alice.token);

  // Même le propriétaire de la commande n'a pas le droit de changer son statut.
  assert.equal((await app.patchStatut(commande.id, "en_preparation", alice.token)).status, 403);
  assert.equal((await app.patchStatut(commande.id, "en_preparation", bob.token)).status, 403);
  assert.equal((await app.patchStatut(commande.id, "en_preparation", undefined)).status, 401);
  assert.equal((await app.patchStatut(commande.id, "en_preparation", "FAUX")).status, 401);

  assert.equal(statutEnBase(commande.id), "en_attente");
});

test("Persistance : après un PATCH 200, une nouvelle lecture de SQLite donne le nouveau statut", async () => {
  const commande = await app.creerCommande(alice.token);

  const res = await app.patchStatut(commande.id, "en_preparation", tokenEmploye);
  assert.equal(res.status, 200);

  // 1) lecture directe dans le fichier SQLite, 2) relecture par l'API.
  assert.equal(statutEnBase(commande.id), "en_preparation");
  const relue = await app.request(`/api/commandes/${commande.id}`, { token: alice.token });
  assert.equal(relue.status, 200);
  assert.equal(relue.data.statut, "en_preparation");
});

test("Chaîne complète en_attente → en_preparation → prete → livree, puis état terminal (admin inclus)", async () => {
  const commande = await app.creerCommande(alice.token);

  assert.equal((await app.patchStatut(commande.id, "en_preparation", tokenEmploye)).data.statut, "en_preparation");
  assert.equal((await app.patchStatut(commande.id, "prete", tokenAdmin)).data.statut, "prete");
  const livree = await app.patchStatut(commande.id, "livree", tokenEmploye);
  assert.equal(livree.status, 200);
  assert.equal(livree.data.statut, "livree");

  // livree est terminal : aucune transition, pas même la répétition.
  for (const statut of ["livree", "prete", "en_preparation", "en_attente"]) {
    assert.equal((await app.patchStatut(commande.id, statut, tokenEmploye)).status, 409, statut);
  }
  assert.equal(statutEnBase(commande.id), "livree");
});

test("Répétition et retour arrière interdits : 409", async () => {
  const commande = await app.creerCommande(alice.token);
  await app.patchStatut(commande.id, "en_preparation", tokenEmploye);
  await app.patchStatut(commande.id, "prete", tokenEmploye);

  assert.equal((await app.patchStatut(commande.id, "prete", tokenEmploye)).status, 409); // répéter
  assert.equal((await app.patchStatut(commande.id, "en_preparation", tokenEmploye)).status, 409); // reculer d'un cran
  assert.equal((await app.patchStatut(commande.id, "en_attente", tokenEmploye)).status, 409); // revenir au début
  assert.equal(statutEnBase(commande.id), "prete");
});

test("Données invalides : 400 (identifiant, statut absent, annulee, inconnu, mauvais type)", async () => {
  const commande = await app.creerCommande(alice.token);
  const chemin = `/api/commandes/${commande.id}/statut`;
  const patch = (body) => app.request(chemin, { method: "PATCH", token: tokenEmploye, body });

  assert.equal((await app.patchStatut("abc", "en_preparation", tokenEmploye)).status, 400);
  assert.equal((await app.patchStatut("0", "en_preparation", tokenEmploye)).status, 400);
  assert.equal((await app.patchStatut("-3", "en_preparation", tokenEmploye)).status, 400);
  assert.equal((await patch({})).status, 400);
  assert.equal((await patch({ statut: null })).status, 400);
  assert.equal((await patch({ statut: 42 })).status, 400);
  assert.equal((await patch({ statut: ["prete"] })).status, 400);
  assert.equal((await patch({ statut: "annulee" })).status, 400);
  assert.equal((await patch({ statut: "inconnu" })).status, 400);
  assert.equal((await patch({ statut: "__proto__" })).status, 400);

  assert.equal(statutEnBase(commande.id), "en_attente");
});

test("Commande inconnue avec des données valides : 404", async () => {
  const res = await app.patchStatut(999999, "en_preparation", tokenEmploye);
  assert.equal(res.status, 404);
});

test("Pas d'usurpation : seuls le jeton et body.statut comptent (userId, role, total ignorés)", async () => {
  const commande = await app.creerCommande(alice.token);

  const res = await app.request(`/api/commandes/${commande.id}/statut`, {
    method: "PATCH",
    token: tokenEmploye,
    body: { statut: "en_preparation", userId: bob.id, role: "admin", total: 0.01 },
  });

  assert.equal(res.status, 200);
  assert.equal(res.data.userId, alice.id);
  assert.equal(res.data.total, commande.total);
});

test("Modification concurrente : l'UPDATE conditionnel échoue si le statut a changé entre-temps", async () => {
  const repo = new CommandeRepo();
  const commande = await app.creerCommande(alice.token);

  // Quelqu'un d'autre fait avancer la commande après notre lecture…
  assert.equal(repo.updateStatut(commande.id, "en_attente", "en_preparation"), true);

  // …notre écriture, basée sur l'ancien statut « en_attente », est refusée et n'écrit rien.
  assert.equal(repo.updateStatut(commande.id, "en_attente", "en_preparation"), false);
  assert.equal(repo.updateStatut(commande.id, "en_attente", "prete"), false);
  assert.equal(statutEnBase(commande.id), "en_preparation");
});