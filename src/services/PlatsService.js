import { HttpError } from "../errors/HttpError.js";

export class PlatsService {
  constructor(repo) {
    this.repo = repo;
  }

  getAll = (disponible) => {
    if (
      disponible !== undefined &&
      disponible !== "true" &&
      disponible !== "false"
    ) {
      throw new HttpError(400, "filtre disponible invalide");
    }
    let filtre;
    if (disponible !== undefined) {
      filtre = disponible === "true";
    }

    return this.repo.getAll(filtre).map(this.formatPlat);
  };
  getOneById = (pid) => {
    const id = Number(pid);
    if (!Number.isSafeInteger(id) || id <= 0) {
      throw new HttpError(400, "Identifiant invalide");
    }
    const plat = this.repo.getOneById(id);
    if (!plat) {
      throw new HttpError(404, "Plat introuvable");
    }
    return this.formatPlat(plat);
  };

  storeOne = (body) => {
    const { nom, prix, disponible = true, stock = 0 } = body ?? {};

    if (
      typeof nom !== "string" ||
      !nom.trim() ||
      typeof prix !== "number" ||
      !Number.isFinite(prix) ||
      prix <= 0 ||
      typeof disponible !== "boolean" ||
      !Number.isSafeInteger(stock) ||
      stock < 0
    ) {
      throw new HttpError(400, "Plat invalide");
    }

    const cents = Math.round(prix * 100);
    if (!Number.isSafeInteger(cents) || cents <= 0) {
      throw new HttpError(400, "Prix invalide");
    }

    const plat = {
      nom: nom.trim(),
      prix_centimes: cents,
      disponible,
      stock,
    };
    const storedPlat = this.repo.storeOne(plat);
    return this.formatPlat(storedPlat);
  };

  formatPlat = (plat) => {
    return {
      id: plat.id,
      nom: plat.nom,
      prix: plat.prix_centimes / 100,
      disponible: Boolean(plat.disponible),
      stock: plat.stock,
    };
  };
}
