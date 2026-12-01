import { db } from "../db/connection.js";

export class PlatsRepo {
  getAll = (disponible) => {
    if (disponible === undefined) {
      return db
        .prepare(
          `
      SELECT * FROM plats ORDER BY id
      `,
        )
        .all();
    }
    return db
      .prepare(
        `
      SELECT * FROM plats WHERE disponible = ? ORDER BY id
      `,
      )
      .all(disponible ? 1 : 0);
  };

  getOneById = (id) => {
    return db
      .prepare(
        `
      SELECT * FROM plats WHERE id = ?
      `,
      )
      .get(id);
  };

  decrementerStock = (id, quantite) => {
    const result = db.prepare(`
      UPDATE plats SET stock = stock - ?
      WHERE id = ? AND stock >= ?
    `).run(quantite, id, quantite);

    return result.changes === 1;
  };

  storeOne = (plat) => {
    const result = db
      .prepare(
        `
      INSERT INTO plats (nom, prix_centimes, disponible, stock) VALUES (?, ?, ?, ?)
      `,
      )
      .run(plat.nom, plat.prix_centimes, plat.disponible ? 1 : 0, plat.stock);

    return this.getOneById(Number(result.lastInsertRowid));
  };
}
