import { spawnSync } from "node:child_process";
const target = process.env.DATABASE_URL_TEST;
if (!target || !new URL(target).pathname.endsWith("_test"))
  throw Error("DATABASE_URL_TEST must point to an isolated *_test database");
const result = spawnSync(process.execPath, ["apps/api/dist/db/migrate.js"], {
  stdio: "inherit",
  env: { ...process.env, DATABASE_URL: target },
});
process.exit(result.status ?? 1);
