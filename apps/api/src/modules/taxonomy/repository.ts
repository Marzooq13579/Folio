import type { TaxonomyItem } from "@folio/contracts";
import type { DB } from "../../db/query.js";
export type Taxonomy = "categories" | "tags";
const fields = "id,name,version";
/** Lists the owner's labels only. */
export async function list(db: DB, user: string, kind: Taxonomy) {
  return (
    await db.query<TaxonomyItem>(
      "SELECT " + fields + " FROM " + kind + " WHERE user_id=$1 ORDER BY lower(name),id",
      [user],
    )
  ).rows;
}
/** Creates an owned label; the unique index enforces case-insensitive uniqueness. */
export async function create(db: DB, user: string, kind: Taxonomy, name: string) {
  return (
    await db.query<TaxonomyItem>(
      "INSERT INTO " + kind + "(user_id,name) VALUES($1,$2) RETURNING " + fields,
      [user, name],
    )
  ).rows[0]!;
}
/** Locks a label before mutation or association updates. */
export async function lock(db: DB, user: string, kind: Taxonomy, id: string) {
  return (
    await db.query<TaxonomyItem>(
      "SELECT " + fields + " FROM " + kind + " WHERE user_id=$1 AND id=$2 FOR UPDATE",
      [user, id],
    )
  ).rows[0];
}
/** Renames a previously locked label with its expected version. */
export async function rename(
  db: DB,
  user: string,
  kind: Taxonomy,
  id: string,
  name: string,
  version: number,
) {
  return (
    await db.query<TaxonomyItem>(
      "UPDATE " +
        kind +
        " SET name=$3,version=version+1,updated_at=now() WHERE user_id=$1 AND id=$2 AND version=$4 RETURNING " +
        fields,
      [user, id, name, version],
    )
  ).rows[0]!;
}
/** Clears associations and bumps affected note versions before deleting a label. */
export async function remove(db: DB, user: string, kind: Taxonomy, id: string, version: number) {
  if (kind === "categories")
    await db.query(
      "UPDATE notes SET category_id=NULL,version=version+1,updated_at=now() WHERE user_id=$1 AND category_id=$2",
      [user, id],
    );
  else
    await db.query(
      "UPDATE notes SET version=version+1,updated_at=now() WHERE user_id=$1 AND id IN (SELECT note_id FROM note_tags WHERE user_id=$1 AND tag_id=$2)",
      [user, id],
    );
  await db.query("DELETE FROM " + kind + " WHERE user_id=$1 AND id=$2 AND version=$3", [
    user,
    id,
    version,
  ]);
}
