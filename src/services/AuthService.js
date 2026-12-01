import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { HttpError } from "../errors/HttpError.js";
import { Role } from "../enums/Role.js";

export class AuthService {
  constructor(repo, jwtSecret) {
    this.repo = repo;
    this.jwtSecret = jwtSecret;
  }

  normaliserEmail = (email) => {
    return typeof email === "string" ? email.trim().toLowerCase() : "";
  };

  emailValide = (email) => {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
  };

  passwordValide = (password) => {
    return typeof password === "string" && password.length >= 12 &&
      Buffer.byteLength(password, "utf8") <= 72;
  };

  register = async (body) => {
    const email = this.normaliserEmail(body?.email);
    const password = body?.password;

    if (!this.emailValide(email) || !this.passwordValide(password)) {
      throw new HttpError(400, "Email ou mot de passe invalide (12 caractères minimum, 72 octets maximum)");
    }
    if (this.repo.getOneByEmail(email)) {
      throw new HttpError(409, "Compte déjà existant");
    }

    const hash = await bcrypt.hash(password, 12);
    try {
      // Le rôle vient du serveur, jamais de body.role.
      return this.repo.storeOne(email, hash, Role.ETUDIANT);
    } catch (err) {
      if (err.code === "SQLITE_CONSTRAINT_UNIQUE") {
        throw new HttpError(409, "Compte déjà existant");
      }
      throw err;
    }
  };

  login = async (body) => {
    const email = this.normaliserEmail(body?.email);
    const password = body?.password;
    if (!this.emailValide(email) || !this.passwordValide(password)) {
      throw new HttpError(401, "Identifiants invalides");
    }

    const user = this.repo.getOneByEmail(email);
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      throw new HttpError(401, "Identifiants invalides");
    }

    const token = jwt.sign({}, this.jwtSecret, {
      subject: String(user.id),
      expiresIn: "1h",
      algorithm: "HS256",
      issuer: "pausedej-api",
      audience: "pausedej-client",
    });
    return { token, tokenType: "Bearer", expiresIn: 3600 };
  };

  verifyToken = (token) => {
    let payload;
    try {
      payload = jwt.verify(token, this.jwtSecret, {
        algorithms: ["HS256"],
        issuer: "pausedej-api",
        audience: "pausedej-client",
      });
    } catch {
      throw new HttpError(401, "Session invalide ou expirée");
    }

    const id = Number(payload?.sub);
    if (!Number.isSafeInteger(id) || id <= 0) {
      throw new HttpError(401, "Session invalide");
    }

    // Le rôle est relu en base à chaque requête, pas extrait du JWT.
    const user = this.repo.getOneById(id);
    if (!user || !Object.values(Role).includes(user.role)) {
      throw new HttpError(401, "Session invalide");
    }
    return user;
  };
}
