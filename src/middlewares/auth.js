import { HttpError } from "../errors/HttpError.js";

export class AuthMiddleware {
  constructor(service) {
    this.service = service;
  }

  requireAuth = (req, res, next) => {
    const header = req.get("Authorization");
    const match = typeof header === "string" && /^Bearer (\S+)$/i.exec(header);
    if (!match) {
      return next(new HttpError(401, "Authentification requise"));
    }

    try {
      req.user = this.service.verifyToken(match[1]);
    } catch (err) {
      return next(err);
    }
    next();
  };

  requireRole = (...roles) => {
    return (req, res, next) => {
      if (!req.user) {
        return next(new HttpError(401, "Authentification requise"));
      }
      if (!roles.includes(req.user.role)) {
        return next(new HttpError(403, "Accès interdit"));
      }
      next();
    };
  };
}
