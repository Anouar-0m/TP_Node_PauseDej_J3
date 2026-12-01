import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";

const dir = mkdtempSync(join(tmpdir(), "pausedej-auth-"));
process.env.NODE_ENV = "test";
process.env.DB_PATH = join(dir, "test.sqlite");
process.env.JWT_SECRET = randomBytes(32).toString("hex");
process.env.PORT = "3002";
execFileSync(process.execPath, ["scripts/init-db.js"], { env: process.env });
const password = "MotDePasseDemo2026!";
for (const role of ["employe", "admin"]) {
  execFileSync(process.execPath, ["scripts/create-staff.js"], { env: { ...process.env, STAFF_EMAIL: `${role}@example.test`, STAFF_PASSWORD: password, STAFF_ROLE: role } });
}
const { default: app } = await import("../src/app.js");
const { db } = await import("../src/db/connection.js");
let server, base;
before(async () => {
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  if (server) await new Promise((resolve, reject) => server.close(err => err ? reject(err) : resolve()));
  db.close();
  rmSync(dir, { recursive: true, force: true });
});
async function request(path, { method = "GET", body, token } = {}) {
  const headers = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, data: await res.json() };
}
async function login(email) {
  const res = await request("/api/auth/login", { method: "POST", body: { email, password } });
  assert.equal(res.status, 200);
  return res.data.token;
}

test("Recette du matin : identité, rôles, propriété des commandes", async () => {
  assert.equal((await request("/health")).status, 200);
  assert.equal((await request("/api/plats")).status, 200);
  const alice = await request("/api/auth/register", { method: "POST", body: { email: " Alice@example.test ", password, role: "admin" } });
  assert.equal(alice.status, 201);
  assert.equal(alice.data.role, "etudiant");
  assert.equal(alice.data.email, "alice@example.test");
  assert.equal("password_hash" in alice.data, false);
  const bob = await request("/api/auth/register", { method: "POST", body: { email: "bob@example.test", password } });
  assert.equal(bob.status, 201);
  const duplicate = await request("/api/auth/register", { method: "POST", body: { email: "alice@example.test", password } });
  assert.equal(duplicate.status, 409);
  const bad = await request("/api/auth/login", { method: "POST", body: { email: "alice@example.test", password: "MauvaisMotDePasse2026" } });
  assert.equal(bad.status, 401);
  const unknown = await request("/api/auth/login", { method: "POST", body: { email: "absent@example.test", password: "MauvaisMotDePasse2026" } });
  assert.deepEqual(bad, unknown);
  const token = await login("alice@example.test");
  const bobToken = await login("bob@example.test");
  const staffToken = await login("employe@example.test");
  const adminToken = await login("admin@example.test");
  assert.equal((await request("/api/commandes/miennes")).status, 401);
  assert.equal((await request("/api/commandes/miennes", { token: "FAUX" })).status, 401);
  assert.equal((await request("/api/commandes", { token })).status, 403);
  assert.equal((await request("/api/commandes", { token: staffToken })).status, 200);
  const plat = { nom: "Salade", prix: 7, stock: 5 };
  assert.equal((await request("/api/plats", { method: "POST", body: plat, token })).status, 403);
  assert.equal((await request("/api/plats", { method: "POST", body: plat, token: staffToken })).status, 403);
  assert.equal((await request("/api/plats", { method: "POST", body: plat, token: adminToken })).status, 201);
  const creation = await request("/api/commandes", { method: "POST", token, body: { userId: bob.data.id, lignes: [{ platId: 1, quantite: 1 }] } });
  assert.equal(creation.status, 201);
  assert.equal(creation.data.userId, alice.data.id);
  const path = `/api/commandes/${creation.data.id}`;
  assert.equal((await request(path, { token })).status, 200);
  assert.equal((await request(path, { token: bobToken })).status, 404);
  assert.equal((await request(path, { token: staffToken })).status, 200);
  assert.equal((await request("/api/commandes/miennes", { token })).data.length, 1);
  assert.deepEqual((await request("/api/commandes/miennes", { token: bobToken })).data, []);
  // Un changement de rôle prend effet sans réémettre le JWT.
  db.prepare("UPDATE users SET role = 'etudiant' WHERE email = ?").run("employe@example.test");
  assert.equal((await request("/api/commandes", { token: staffToken })).status, 403);
});
