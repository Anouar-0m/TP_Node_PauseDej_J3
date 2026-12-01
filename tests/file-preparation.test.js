// Fonctionnalité B : GET /api/commandes/a-preparer
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { demarrerApplication } from "./helpers/application.js";

let app;
let alice;
let tokenEmploye;
let tokenAdmin;

before(async () => {
  app = await demarrerApplication();

  alice = await app.creerEtudiant("alice@example.test");
  tokenEmploye = await app.login("employe@example.test");
  tokenAdmin = await app.login("admin@example.test");
});

after(async () => {
  await app.fermer();
});

// Les tests d'un fichier s'exécutent dans l'ordre : celui-ci passe en premier, la base est vide.
test("Aucune commande à préparer : 200 et []", async () => {
  const res = await app.request("/api/commandes/a-preparer", { token: tokenEmploye });

  assert.equal(res.status, 200);
  assert.deepEqual(res.data, []);
});

test("Droits : 401 sans jeton ou jeton invalide, 403 étudiant, 200 employé et admin", async () => {
  assert.equal((await app.request("/api/commandes/a-preparer")).status, 401);
  assert.equal((await app.request("/api/commandes/a-preparer", { token: "FAUX" })).status, 401);
  assert.equal((await app.request("/api/commandes/a-preparer", { token: alice.token })).status, 403);
  assert.equal((await app.request("/api/commandes/a-preparer", { token: tokenEmploye })).status, 200);
  assert.equal((await app.request("/api/commandes/a-preparer", { token: tokenAdmin })).status, 200);
});

test("La file contient seulement en_attente et en_preparation, triées par id croissant, au format habituel", async () => {
  const c1 = await app.creerCommande(alice.token); // reste en_attente
  const c2 = await app.creerCommande(alice.token); // en_preparation
  const c3 = await app.creerCommande(alice.token); // prete
  const c4 = await app.creerCommande(alice.token); // livree
  const c5 = await app.creerCommande(alice.token); // reste en_attente

  await app.patchStatut(c2.id, "en_preparation", tokenEmploye);
  await app.patchStatut(c3.id, "en_preparation", tokenEmploye);
  await app.patchStatut(c3.id, "prete", tokenEmploye);
  await app.patchStatut(c4.id, "en_preparation", tokenEmploye);
  await app.patchStatut(c4.id, "prete", tokenEmploye);
  await app.patchStatut(c4.id, "livree", tokenEmploye);

  const res = await app.request("/api/commandes/a-preparer", { token: tokenEmploye });

  assert.equal(res.status, 200);
  assert.deepEqual(res.data.map((c) => c.id), [c1.id, c2.id, c5.id]);
  assert.deepEqual(res.data.map((c) => c.statut), ["en_attente", "en_preparation", "en_attente"]);

  // Même format JSON que GET /api/commandes/:id.
  for (const commande of res.data) {
    const unique = await app.request(`/api/commandes/${commande.id}`, { token: tokenEmploye });
    assert.deepEqual(commande, unique.data);
  }
});

test("Une commande héritée sans propriétaire est dans la file du personnel mais invisible pour un étudiant", async () => {
  const id = Number(
    app.db
      .prepare("INSERT INTO commandes(total_centimes, statut) VALUES(0, 'en_attente')")
      .run().lastInsertRowid,
  );

  const file = await app.request("/api/commandes/a-preparer", { token: tokenEmploye });
  const ids = file.data.map((c) => c.id);
  assert.ok(ids.includes(id));
  assert.deepEqual(ids, [...ids].sort((a, b) => a - b));
  assert.equal(file.data.find((c) => c.id === id).userId, null);

  assert.equal((await app.request(`/api/commandes/${id}`, { token: alice.token })).status, 404);
  assert.equal((await app.request("/api/commandes/miennes", { token: alice.token })).data.some((c) => c.id === id), false);
});

test("Les autres routes continuent de fonctionner (/miennes, /, /:id, POST)", async () => {
  const nouvelle = await app.creerCommande(alice.token);

  assert.equal((await app.request("/api/commandes/miennes", { token: alice.token })).status, 200);
  assert.equal((await app.request("/api/commandes", { token: alice.token })).status, 403);
  assert.equal((await app.request("/api/commandes", { token: tokenEmploye })).status, 200);
  assert.equal((await app.request(`/api/commandes/${nouvelle.id}`, { token: alice.token })).status, 200);
  assert.equal((await app.request("/api/commandes/abc", { token: alice.token })).status, 400);
});