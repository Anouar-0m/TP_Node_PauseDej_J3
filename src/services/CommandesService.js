import { HttpError } from "../errors/HttpError.js";
import { Role } from "../enums/Role.js";
import { StatutCommande } from "../enums/StatutCommande.js";

export class CommandesService {
  constructor(repo, platsRepo, transaction) {
    this.repo = repo;
    this.platsRepo = platsRepo;
    this.transaction = transaction;
  }

  getAll = () => {
    return this.repo.getAll();
  };

  getMiennes = (userId) => {
    return this.repo.getAllByUserId(userId);
  };

  getOneById = (rawId, user) => {
    const id = Number(rawId);

    if (!Number.isSafeInteger(id) || id <= 0) {
      throw new HttpError(400, "Identifiant invalide");
    }

    const commande = this.repo.getOneById(id);

    if (!commande) {
      throw new HttpError(404, "Commande introuvable");
    }

    // Même réponse pour une commande absente ou appartenant à autrui.
    if (user.role === Role.ETUDIANT && commande.userId !== user.id) {
      throw new HttpError(404, "Commande introuvable");
    }

    return commande;
  };

  validateLigne = (ligne) => {
    if (
      !ligne ||
      typeof ligne !== "object" ||
      Array.isArray(ligne) ||
      !Number.isSafeInteger(ligne.platId) ||
      ligne.platId <= 0 ||
      !Number.isSafeInteger(ligne.quantite) ||
      ligne.quantite <= 0
    ) {
      throw new HttpError(400, "Ligne de commande invalide");
    }
  };

  storeOne = (body, userId) => {
    const lignes = body?.lignes;

    if (!Array.isArray(lignes) || lignes.length === 0) {
      throw new HttpError(400, "Au moins une ligne de commande est requise");
    }

    return this.transaction(() => {
      let totalCentimes = 0;

      const lignesValidees = [];

      for (const ligne of lignes) {
        this.validateLigne(ligne);

        const plat = this.platsRepo.getOneById(ligne.platId);

        if (!plat || !plat.disponible) {
          throw new HttpError(400, "Plat inexistant ou indisponible");
        }

        // Dans la même transaction : le stock est restauré en cas d'erreur.
        if (!this.platsRepo.decrementerStock(plat.id, ligne.quantite)) {
          throw new HttpError(409, "Stock insuffisant");
        }

        totalCentimes += plat.prix_centimes * ligne.quantite;

        if (!Number.isSafeInteger(totalCentimes)) {
          throw new HttpError(400, "Total trop élevé");
        }

        lignesValidees.push({
          platId: plat.id,
          nom: plat.nom,
          quantite: ligne.quantite,
          prixUnitaireCentimes: plat.prix_centimes,
        });
      }

      const commandeId = this.repo.storeOne({
        totalCentimes,
        statut: StatutCommande.EN_ATTENTE,
        userId,
      });

      for (const ligne of lignesValidees) {
        this.repo.storeLigne(commandeId, ligne);
      }

      return this.repo.getOneById(commandeId);
    });
  };
}
