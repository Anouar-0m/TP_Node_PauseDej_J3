import "dotenv/config";
const port = Number(process.env.PORT ?? 3002);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("Port Invalide");
}

const jwtSecret = process.env.JWT_SECRET;
if (
  typeof jwtSecret !== "string" ||
  Buffer.byteLength(jwtSecret, "utf8") < 32 ||
  jwtSecret.includes("REMPLACER")
) {
  throw new Error("JWT_SECRET invalide : générez un secret aléatoire d’au moins 32 octets");
}

export const config = Object.freeze({
  port,
  jwtSecret,
  dbPath: process.env.DB_PATH ?? "./data/pausedj.sqlite",
});
