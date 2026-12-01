function attendre(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function preparer(name, mustFail = false) {
  await attendre(600);
  if (mustFail) throw new Error("Nous somme en rupture de " + name);
  return `Votre ${name} est prêt!`;
}
