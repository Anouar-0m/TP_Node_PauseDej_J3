// Point d'assemblage partagé : les trois routeurs utilisent la même chaîne auth.
import { config } from "../config.js";
import { UsersRepo } from "../repos/UsersRepo.js";
import { AuthService } from "../services/AuthService.js";
import { AuthMiddleware } from "../middlewares/auth.js";

const usersRepo = new UsersRepo();
export const authService = new AuthService(usersRepo, config.jwtSecret);
export const authMiddleware = new AuthMiddleware(authService);
