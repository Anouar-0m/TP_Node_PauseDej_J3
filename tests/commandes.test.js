import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";

const dir = mkdtempSync(join(tmpdir(), "pausedej-commandes-"));
process.env.DB_PATH = join(dir, "test.sqlite");
process.env.JWT_SECRET = randomBytes(32).toString("hex");
process.env.PORT = "3002";
execFileSync(process.execPath, ["scripts/init-db.js"], { env: process.env });
const { db } = await import("../src/db/connection.js");
const { transaction } = await import("../src/db/transaction.js");
const { CommandesService } = await import("../src/services/CommandesService.js");
const { CommandeRepo } = await import("../src/repos/CommandeRepo.js");
const { PlatsRepo } = await import("../src/repos/PlatsRepo.js");
const { UsersRepo } = await import("../src/repos/UsersRepo.js");
const { Role } = await import("../src/enums/Role.js");
const users = new UsersRepo();
const repo = new CommandeRepo();
const plats = new PlatsRepo();
const service = new CommandesService(repo, plats, transaction);
// Ici, le hachage est un simple placeholder : ce test ne réalise aucun login.
const alice = users.storeOne("alice@example.test", "non-utilise-par-ce-test", Role.ETUDIANT);
const bob = users.storeOne("bob@example.test", "non-utilise-par-ce-test", Role.ETUDIANT);
const staff = users.storeOne("staff@example.test", "non-utilise-par-ce-test", Role.EMPLOYE);

after(() => { db.close(); rmSync(dir, { recursive: true, force: true }); });

test("Une commande est attribuée au compte authentifié, pas au corps", () => {
  const stock = plats.getOneById(1).stock;
  const commande = service.storeOne({ userId: bob.id, lignes: [{ platId: 1, quantite: 2 }] }, alice.id);
  assert.equal(commande.userId, alice.id);
  assert.equal(commande.total, 17);
  assert.equal(commande.statut, "en_attente");
  assert.equal(plats.getOneById(1).stock, stock - 2);
  assert.equal(service.getOneById(commande.id, alice).id, commande.id);
  assert.equal(service.getOneById(commande.id, staff).id, commande.id);
  assert.throws(() => service.getOneById(commande.id, bob), { status: 404 });
  assert.deepEqual(service.getMiennes(bob.id), []);
  assert.equal(service.getMiennes(alice.id)[0].id, commande.id);
});

test("Le stock et la commande sont annulés si une ligne suivante échoue", () => {
  const stock = plats.getOneById(1).stock;
  const nombre = repo.getAll().length;
  assert.throws(() => service.storeOne({ lignes: [{ platId: 1, quantite: 1 }, { platId: 1, quantite: stock + 1 }] }, alice.id), { status: 409 });
  assert.equal(plats.getOneById(1).stock, stock);
  assert.equal(repo.getAll().length, nombre);
});

test("Une commande héritée du J2 n'est pas visible par un étudiant", () => {
  const id = Number(db.prepare("INSERT INTO commandes(total_centimes, statut) VALUES(0, 'en_attente')").run().lastInsertRowid);
  assert.equal(repo.getOneById(id).userId, null);
  assert.throws(() => service.getOneById(id, alice), { status: 404 });
  assert.equal(service.getOneById(id, staff).id, id);
});
