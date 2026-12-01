import { HttpError } from "../errors/HttpError.js";
import { Role } from "../enums/Role.js";
import { StatutCommande } from "../enums/StatutCommande.js";

// Workflow strict : chaque statut n'a qu'un seul successeur autorisé.
// LIVREE n'a pas de clé : c'est un état terminal.
// ANNULEE n'a pas de clé non plus : hors périmètre de ce TP.
const TRANSITIONS = Object.freeze({
  [StatutCommande.EN_ATTENTE]: StatutCommande.EN_PREPARATION,
  [StatutCommande.EN_PREPARATION]: StatutCommande.PRETE,
  [StatutCommande.PRETE]: StatutCommande.LIVREE,
});

// Statuts qu'un client peut demander. ANNULEE est exclu (400).
// EN_ATTENTE reste « demandable » : le demander est une transition interdite (409).
const STATUTS_DEMANDABLES = Object.freeze(
  Object.values(StatutCommande).filter(
    (statut) => statut !== StatutCommande.ANNULEE,
  ),
);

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

  // File de préparation : ce qui reste à traiter pour la cuisine.
  getAPreparer = () => {
    return this.repo.getAllByStatuts([
      StatutCommande.EN_ATTENTE,
      StatutCommande.EN_PREPARATION,
    ]);
  };

  updateStatut = (rawId, body) => {
    const id = Number(rawId);

    if (!Number.isSafeInteger(id) || id <= 0) {
      throw new HttpError(400, "Identifiant invalide");
    }

    // Seul body.statut est lu : aucun autre champ du corps n'est utilisé.
    const statutDemande = body?.statut;

    if (
      typeof statutDemande !== "string" ||
      !STATUTS_DEMANDABLES.includes(statutDemande)
    ) {
      throw new HttpError(400, "Statut absent ou non autorisé");
    }

    // Lecture, contrôle et écriture dans une seule transaction (verrou d'écriture immédiat).
    return this.transaction(() => {
      const commande = this.repo.getOneById(id);

      if (!commande) {
        throw new HttpError(404, "Commande introuvable");
      }

      if (TRANSITIONS[commande.statut] !== statutDemande) {
        throw new HttpError(
          409,
          `Transition interdite : ${commande.statut} → ${statutDemande}`,
        );
      }

      // Garde-fou : l'UPDATE ne réussit que si le statut n'a pas bougé entre-temps.
      if (!this.repo.updateStatut(id, commande.statut, statutDemande)) {
        throw new HttpError(409, "La commande a été modifiée entre-temps");
      }

      return this.repo.getOneById(id);
    });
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