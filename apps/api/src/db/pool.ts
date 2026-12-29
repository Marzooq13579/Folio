import pg from "pg";
import type { Config } from "../config.js";

/** Creates a bounded pool with connection and statement timeouts. */
export function createPool(config: Config) {
  if (!config.DATABASE_URL) throw new Error("DATABASE_URL is required");
  return new pg.Pool({
    connectionString: config.DATABASE_URL,
    max: 10,
    connectionTimeoutMillis: 3000,
    statement_timeout: 10000,
  });
}
