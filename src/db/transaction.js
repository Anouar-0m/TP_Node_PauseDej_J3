import { db } from "./connection.js";

export function transaction(callback) {
  const operation = db.transaction(callback);

  return operation.immediate();
}
