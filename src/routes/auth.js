import { Router } from "express";
import { AuthController } from "../controllers/AuthController.js";
import { authService } from "../composition/auth.js";

const authRouter = Router();
const controller = new AuthController(authService);

authRouter.post("/register", controller.register);
authRouter.post("/login", controller.login);

export default authRouter;
