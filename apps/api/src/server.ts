import { config as dotenv } from "dotenv";
import { fileURLToPath } from "node:url";
import { pino } from "pino";
import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { createPool } from "./db/pool.js";
dotenv({ path: fileURLToPath(new URL("../../../.env", import.meta.url)) });
const config = loadConfig(),
  logger = pino({ level: config.LOG_LEVEL }),
  pool = createPool(config);
let draining = false;
pool.on("error", () => logger.error("Idle database connection failed"));
const server = createApp({ config, pool, draining: () => draining }).listen(config.PORT, () =>
  logger.info({ port: config.PORT }, "Folio API listening"),
);
/** Stops accepting traffic and drains the DB pool within the container grace period. */
function shutdown() {
  if (draining) return;
  draining = true;
  const timeout = setTimeout(() => process.exit(1), 10000);
  timeout.unref();
  server.close(async (error) => {
    try {
      await pool.end();
    } finally {
      clearTimeout(timeout);
      process.exit(error ? 1 : 0);
    }
  });
}
process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);
