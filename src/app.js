// Point d'entrée Node.js. Le serveur Express est importable sans écouter un port.
import app from "./server.js";
import { config } from "./config.js";

if (process.env.NODE_ENV !== "test") {
  app.listen(config.port, () => {
    console.log(`Backend PauseDej sur http://localhost:${config.port}`);
  });
}

export default app;
