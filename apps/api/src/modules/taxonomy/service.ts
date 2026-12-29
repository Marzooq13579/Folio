import type { Pool } from "pg";
import { transaction } from "../../db/transaction.js";
import { assertVersion } from "../../middleware/http.js";
import * as repo from "./repository.js";
/** Serializes label edits/deletes with note association writes. */
export async function changeLabel(
  pool: Pool,
  user: string,
  kind: repo.Taxonomy,
  id: string,
  version: number,
  name?: string,
) {
  return transaction(pool, async (db) => {
    assertVersion(await repo.lock(db, user, kind, id), version);
    if (name !== undefined) return repo.rename(db, user, kind, id, name, version);
    await repo.remove(db, user, kind, id, version);
  });
}
