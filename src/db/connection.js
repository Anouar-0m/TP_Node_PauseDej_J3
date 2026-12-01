import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import Database from "better-sqlite3";

import { config } from "../config.js";

mkdirSync(dirname(config.dbPath), {
  recursive: true,
});

export const db = new Database(config.dbPath);

db.pragma("foreign_keys = ON");
db.pragma("journal_mode = WAL");
