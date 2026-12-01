import express from "express";
import { logger } from "./middlewares/logger.js";
import { addDatetime } from "./middlewares/addDatetime.js";
import platsRouter from "./routes/plats.js";
import commandesRouter from "./routes/commandes.js";
import { notFound } from "./middlewares/notFound.js";
import { errorHandler } from "./middlewares/errorHandler.js";
import authRouter from "./routes/auth.js";

const app = express();

// branchement du middleware en global:
app.use(logger);

app.use(express.json({ limit: "32kb" }));

// middlewares

app.get("/health", addDatetime, (req, res) => {
  res.json({ status: "ok", horodatage: req.dt });
});

app.use("/api/auth", authRouter);
app.use("/api/plats", platsRouter);
app.use("/api/commandes", commandesRouter);

// gestion des routes inconnues
app.use(notFound);

// Gestion centralisée des erreurs
app.use(errorHandler);

export default app;
