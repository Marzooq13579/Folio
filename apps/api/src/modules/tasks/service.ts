import type { Pool } from "pg";
import type { TaskPatch } from "@folio/contracts";
import { transaction } from "../../db/transaction.js";
import { assertVersion } from "../../middleware/http.js";
import * as repo from "./repository.js";
/** Applies a task update only if the expected version still matches. */
export function patchTask(pool: Pool, user: string, id: string, input: TaskPatch) {
  return transaction(pool, async (db) =>
    repo.patch(db, user, assertVersion(await repo.get(db, user, id, true), input.version), input),
  );
}
/** Deletes a task while preventing lost updates. */
export function deleteTask(pool: Pool, user: string, id: string, version: number) {
  return transaction(pool, async (db) => {
    assertVersion(await repo.get(db, user, id, true), version);
    await repo.remove(db, user, id, version);
  });
}
export { list as listOwnedTasks } from "./repository.js";
