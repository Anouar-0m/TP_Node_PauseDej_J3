import { Router } from "express";

import { CommandesController } from "../controllers/CommandesController.js";
import { PlatsRepo } from "../repos/PlatsRepo.js";
import { CommandeRepo } from "../repos/CommandeRepo.js";
import { CommandesService } from "../services/CommandesService.js";
import { transaction } from "../db/transaction.js";

import { authMiddleware } from "../composition/auth.js";
import { Role } from "../enums/Role.js";

const commandesRouter = Router();

const platsRep = new PlatsRepo();
const commandesRep = new CommandeRepo();

const commandServ = new CommandesService(commandesRep, platsRep, transaction);

const controller = new CommandesController(commandServ);

commandesRouter.use(authMiddleware.requireAuth);

// Les routes statiques doivent précéder /:id.
commandesRouter.get("/miennes", controller.getMiennes);
commandesRouter.get("/", authMiddleware.requireRole(Role.EMPLOYE, Role.ADMIN), controller.getAll);
commandesRouter.get("/:id", controller.getOneById);
commandesRouter.post("/", authMiddleware.requireRole(Role.ETUDIANT), controller.createCommande);

export default commandesRouter;
