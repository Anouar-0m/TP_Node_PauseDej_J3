import { db } from "../db/connection.js";
import { Role } from "../enums/Role.js";

export class UsersRepo {
  getOneByEmail = (email) => {
    return db.prepare(`
      SELECT id, email, password_hash, role FROM users WHERE email = ?
    `).get(email);
  };

  getOneById = (id) => {
    // Ne jamais exposer le hachage via req.user ou la réponse d'inscription.
    return db.prepare(`
      SELECT id, email, role FROM users WHERE id = ?
    `).get(id);
  };

  storeOne = (email, passwordHash, role = Role.ETUDIANT) => {
    const result = db.prepare(`
      INSERT INTO users (email, password_hash, role) VALUES (?, ?, ?)
    `).run(email, passwordHash, role);

    return this.getOneById(Number(result.lastInsertRowid));
  };
}
