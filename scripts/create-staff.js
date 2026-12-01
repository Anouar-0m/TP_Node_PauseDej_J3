// Script local, jamais une route HTTP publique.
import bcrypt from "bcryptjs";
import { db } from "../src/db/connection.js";
import { UsersRepo } from "../src/repos/UsersRepo.js";
import { Role } from "../src/enums/Role.js";

try {
  const email = (process.env.STAFF_EMAIL ?? "").trim().toLowerCase();
  const password = process.env.STAFF_PASSWORD ?? "";
  const role = process.env.STAFF_ROLE ?? Role.EMPLOYE;

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
      password.length < 12 || Buffer.byteLength(password, "utf8") > 72) {
    throw new Error("Définir STAFF_EMAIL et STAFF_PASSWORD (12 caractères min., 72 octets max.)");
  }
  if (![Role.EMPLOYE, Role.ADMIN].includes(role)) {
    throw new Error("STAFF_ROLE doit être employe ou admin");
  }

  const repo = new UsersRepo();
  const hash = await bcrypt.hash(password, 12);
  const user = repo.storeOne(email, hash, role);
  console.log(`Compte ${user.role} créé : ${user.email}`);
} finally {
  db.close();
}
