import { db } from "../db/connection.js";

export class CommandeRepo {
  getAll = () => {
    const commandes = db
      .prepare(
        `
      SELECT id FROM commandes
      ORDER BY id DESC
    `,
      )
      .all();

    return commandes.map((commande) => {
      return this.getOneById(commande.id);
    });
  };

  getAllByUserId = (userId) => {
    const commandes = db
      .prepare("SELECT id FROM commandes WHERE user_id = ? ORDER BY id DESC")
      .all(userId);

    return commandes.map((commande) => this.getOneById(commande.id));
  };

  // File de préparation : commandes dont le statut est dans la liste, par id croissant.
  // Seuls des « ? » sont assemblés dans le SQL ; les valeurs restent des paramètres liés.
  getAllByStatuts = (statuts) => {
    const placeholders = statuts.map(() => "?").join(", ");

    const commandes = db
      .prepare(
        `
      SELECT id FROM commandes
      WHERE statut IN (${placeholders})
      ORDER BY id ASC
    `,
      )
      .all(...statuts);

    return commandes.map((commande) => this.getOneById(commande.id));
  };

  getOneById = (id) => {
    const commande = db
      .prepare(
        `
      SELECT * FROM commandes
      WHERE id = ?
    `,
      )
      .get(id);

    if (!commande) {
      return null;
    }

    const lignes = db
      .prepare(
        `
      SELECT * FROM lignes_commandes
      WHERE commande_id = ?
      ORDER BY id
    `,
      )
      .all(id);

    return {
      id: commande.id,
      userId: commande.user_id,
      total: commande.total_centimes / 100,
      statut: commande.statut,
      createdAt: commande.created_at,

      lignes: lignes.map((ligne) => ({
        platId: ligne.plat_id,
        nom: ligne.nom_snapshot,
        quantite: ligne.quantite,
        prixUnitaire: ligne.prix_unitaire_centimes / 100,
      })),
    };
  };

  storeOne = (commande) => {
    const result = db
      .prepare(
        `
      INSERT INTO commandes (
        total_centimes,
        statut,
        user_id
      )
      VALUES (?, ?, ?)
    `,
      )
      .run(commande.totalCentimes, commande.statut, commande.userId);

    return Number(result.lastInsertRowid);
  };

  // Mise à jour conditionnelle : le statut n'est écrit que s'il vaut encore ancienStatut.
  // Retourne false si la commande a changé (ou disparu) entre la lecture et l'écriture.
  updateStatut = (id, ancienStatut, nouveauStatut) => {
    const result = db
      .prepare(
        `
      UPDATE commandes
      SET statut = ?
      WHERE id = ? AND statut = ?
    `,
      )
      .run(nouveauStatut, id, ancienStatut);

    return result.changes === 1;
  };

  storeLigne = (commandeId, ligne) => {
    db.prepare(
      `
      INSERT INTO lignes_commandes (
        commande_id,
        plat_id,
        nom_snapshot,
        quantite,
        prix_unitaire_centimes
      )
      VALUES (?, ?, ?, ?, ?)
    `,
    ).run(
      commandeId,
      ligne.platId,
      ligne.nom,
      ligne.quantite,
      ligne.prixUnitaireCentimes,
    );
  };
}