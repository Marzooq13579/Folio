import { readFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { config as dotenv } from "dotenv";
import { createPool } from "./pool.js";
import { loadConfig } from "../config.js";
import { transaction } from "./transaction.js";

/** Applies numbered migrations under a transactional advisory lock. */
async function migrate() {
  dotenv({ path: fileURLToPath(new URL("../../../../.env", import.meta.url)) });
  const pool = createPool(loadConfig());
  try {
    const dir = new URL("../../migrations/", import.meta.url);
    await transaction(pool, async (client) => {
      await client.query("SELECT pg_advisory_xact_lock(175394136)");
      await client.query(
        "CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz DEFAULT now())",
      );
      for (const name of (await readdir(dir)).filter((n) => /^\d+_.*\.sql$/.test(n)).sort()) {
        if ((await client.query("SELECT 1 FROM schema_migrations WHERE name=$1", [name])).rowCount)
          continue;
        await client.query(await readFile(new URL(name, dir), "utf8"));
        await client.query("INSERT INTO schema_migrations(name) VALUES($1)", [name]);
        console.log("Applied migration", name);
      }
    });
  } finally {
    await pool.end();
  }
}
migrate().catch((error) => {
  console.error("Migration failed:", error instanceof Error ? error.message : "unknown");
  process.exitCode = 1;
});
