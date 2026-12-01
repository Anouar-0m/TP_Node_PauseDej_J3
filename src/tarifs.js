export function calculerPrixTTC(prixHT, tauxTVA = 20) {
  if (!Number.isFinite(prixHT) || prixHT < 0) {
    throw new Error("Prix HT invalide.");
  }
  if (!Number.isFinite(tauxTVA) || tauxTVA < 0) {
    throw new Error("Taux de TVA invalide.");
  }
  return Math.round(prixHT * (1 + tauxTVA / 100) * 100) / 100;
}

export function appliquerRemise(prix, pourcentage) {
  if (
    !Number.isFinite(prix) ||
    prix < 0 ||
    !Number.isFinite(pourcentage) ||
    pourcentage < 0 ||
    pourcentage > 100
  ) {
    throw new Error("Paramètres de remise invalides");
  }
  return Math.round(prix * (1 - pourcentage / 100) * 100) / 100;
}
