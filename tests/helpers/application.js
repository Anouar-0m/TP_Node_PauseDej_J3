// Utilitaire de tests : démarre l'API sur une base SQLite TEMPORAIRE et un port libre.
// Chaque fichier de test tourne dans son propre processus, donc dans sa propre base.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import assert from "node:assert/strict";

export const MOT_DE_PASSE = "MotDePasseDemo2026!";

const script = (nom) =>
  fileURLToPath(new URL(`../../scripts/${nom}`, import.meta.url));

export async function demarrerApplication() {
  const dossier = mkdtempSync(join(tmpdir(), "pausedej-tp-"));
  const dbPath = join(dossier, "test.sqlite");

  // L'environnement doit être fixé AVANT d'importer l'application (config.js le lit à l'import).
  process.env.NODE_ENV = "test";
  process.env.DB_PATH = dbPath;
  process.env.JWT_SECRET = randomBytes(32).toString("hex");
  process.env.PORT = "3002";

  execFileSync(process.execPath, [script("init-db.js")], { env: process.env });

  // Le personnel se crée par script local, jamais par l'inscription publique.
  for (const role of ["employe", "admin"]) {
    execFileSync(process.execPath, [script("create-staff.js")], {
      env: {
        ...process.env,
        STAFF_EMAIL: `${role}@example.test`,
        STAFF_PASSWORD: MOT_DE_PASSE,
        STAFF_ROLE: role,
      },
    });
  }

  const { default: app } = await import("../../src/app.js");
  const { db } = await import("../../src/db/connection.js");

  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;

  const request = async (chemin, { method = "GET", body, token } = {}) => {
    const headers = {};
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch(base + chemin, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, data: await res.json() };
  };

  const login = async (email) => {
    const res = await request("/api/auth/login", {
      method: "POST",
      body: { email, password: MOT_DE_PASSE },
    });
    assert.equal(res.status, 200);
    return res.data.token;
  };

  // Inscription publique (rôle étudiant imposé par le serveur) puis connexion.
  const creerEtudiant = async (email) => {
    const inscription = await request("/api/auth/register", {
      method: "POST",
      body: { email, password: MOT_DE_PASSE },
    });
    assert.equal(inscription.status, 201);
    return { id: inscription.data.id, token: await login(email) };
  };

  // Commande d'une ligne sur le plat 2 (stock initial : 20).
  const creerCommande = async (token, platId = 2) => {
    const res = await request("/api/commandes", {
      method: "POST",
      token,
      body: { lignes: [{ platId, quantite: 1 }] },
    });
    assert.equal(res.status, 201);
    return res.data;
  };

  const patchStatut = (id, statut, token) =>
    request(`/api/commandes/${id}/statut`, {
      method: "PATCH",
      token,
      body: { statut },
    });

  const fermer = async () => {
    await new Promise((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
    db.close();
    rmSync(dossier, { recursive: true, force: true });
  };

  return {
    dbPath,
    db,
    request,
    login,
    creerEtudiant,
    creerCommande,
    patchStatut,
    fermer,
  };
}