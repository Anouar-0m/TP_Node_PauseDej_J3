import { db } from "../src/db/connection.js";

db.exec(`
  CREATE TABLE IF NOT EXISTS plats (
    id INTEGER PRIMARY KEY,
    nom TEXT NOT NULL,
    prix_centimes INTEGER NOT NULL
      CHECK(prix_centimes > 0),
    disponible INTEGER NOT NULL DEFAULT 1
      CHECK(disponible IN (0, 1)),
    stock INTEGER NOT NULL DEFAULT 0
      CHECK(stock >= 0)
  );

  CREATE TABLE IF NOT EXISTS commandes (
    id INTEGER PRIMARY KEY,
    total_centimes INTEGER NOT NULL
      CHECK(total_centimes >= 0),
    statut TEXT NOT NULL DEFAULT 'en_attente',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    user_id INTEGER REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS lignes_commandes (
    id INTEGER PRIMARY KEY,
    commande_id INTEGER NOT NULL
      REFERENCES commandes(id),
    plat_id INTEGER NOT NULL
      REFERENCES plats(id),
    nom_snapshot TEXT NOT NULL,
    quantite INTEGER NOT NULL
      CHECK(quantite > 0),
    prix_unitaire_centimes INTEGER NOT NULL
      CHECK(prix_unitaire_centimes > 0)
  );

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'etudiant'
      CHECK(role IN ('etudiant', 'employe', 'admin'))
  );
`);

// Migration non destructive : les commandes du J2 gardent user_id = NULL.
const colonnes = db.pragma("table_info(commandes)");
if (!colonnes.some((colonne) => colonne.name === "user_id")) {
  db.exec("ALTER TABLE commandes ADD COLUMN user_id INTEGER REFERENCES users(id)");
}
db.exec("CREATE INDEX IF NOT EXISTS idx_commandes_user_id ON commandes(user_id)");

console.log("Tables créées avec succès");

const { total } = db
  .prepare(
    `
  SELECT COUNT(*) AS total FROM plats
`,
  )
  .get();

if (total === 0) {
  const insert = db.prepare(`
    INSERT INTO plats (
      nom,
      prix_centimes,
      disponible,
      stock
    )
    VALUES (?, ?, ?, ?)
  `);

  const seed = db.transaction(() => {
    insert.run("Bowl méditerranéen", 850, 1, 12);
    insert.run("Soupe de lentilles", 550, 1, 20);
    insert.run("Sandwich végétarien", 600, 0, 0);
  });

  seed();
}

console.log("Base de données initialisée");

db.close();
