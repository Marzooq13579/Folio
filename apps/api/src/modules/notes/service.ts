import type { Pool } from "pg";
import type { NotePatch } from "@folio/contracts";
import { transaction } from "../../db/transaction.js";
import { required, type DB } from "../../db/query.js";
import { assertVersion } from "../../middleware/http.js";
import { lock } from "../taxonomy/repository.js";
import * as repo from "./repository.js";
/** Locks owned taxonomy before note rows, in a deterministic order. */
async function validateLinks(db: DB, user: string, category?: string | null, tags?: string[]) {
  if (category) required(await lock(db, user, "categories", category));
  for (const tag of [...(tags ?? [])].sort()) required(await lock(db, user, "tags", tag));
}
/** Creates a note and all associations atomically. */
export function createNote(pool: Pool, user: string, input: repo.NoteFields) {
  return transaction(pool, async (db) => {
    await validateLinks(db, user, input.categoryId, input.tagIds);
    const id = await repo.create(db, user, input);
    await repo.replaceTags(db, user, id, input.tagIds);
    return required(await repo.get(db, user, id));
  });
}
/** Rejects stale edits and preserves omitted associations. */
export function patchNote(pool: Pool, user: string, id: string, input: NotePatch) {
  return transaction(pool, async (db) => {
    await validateLinks(db, user, input.categoryId, input.tagIds);
    const current = assertVersion(await repo.get(db, user, id, true), input.version);
    await repo.patch(db, user, current, input);
    if (input.tagIds !== undefined) await repo.replaceTags(db, user, id, input.tagIds);
    return required(await repo.get(db, user, id));
  });
}
/** Rejects stale or foreign deletes. */
export function deleteNote(pool: Pool, user: string, id: string, version: number) {
  return transaction(pool, async (db) => {
    assertVersion(await repo.get(db, user, id, true), version);
    await repo.remove(db, user, id, version);
  });
}
export { searchOwnedNotes, list as listOwnedNotes } from "./repository.js";
