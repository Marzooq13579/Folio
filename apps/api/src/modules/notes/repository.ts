import type { Note, NoteListQuery, NotePatch } from "@folio/contracts";
import { Conditions, dates, type DB } from "../../db/query.js";
type Row = Omit<Note, "createdAt" | "updatedAt"> & { createdAt: Date; updatedAt: Date };
export type NoteFields = Pick<Note, "title" | "body" | "categoryId" | "tagIds">;
const fields =
  'n.id,n.title,n.body,n.category_id AS "categoryId",n.version,n.created_at AS "createdAt",n.updated_at AS "updatedAt",ARRAY(SELECT nt.tag_id FROM note_tags nt WHERE nt.user_id=n.user_id AND nt.note_id=n.id ORDER BY nt.tag_id) AS "tagIds"';
/** Retrieves one owned note, optionally locking its row for an edit. */
export async function get(db: DB, user: string, id: string, lock = false) {
  const row = (
    await db.query<Row>(
      "SELECT " +
        fields +
        " FROM notes n WHERE n.user_id=$1 AND n.id=$2" +
        (lock ? " FOR UPDATE OF n" : ""),
      [user, id],
    )
  ).rows[0];
  return row && dates(row);
}
/** Applies owner-scoped FTS, taxonomy filters, allowlisted sorting and pagination. */
export async function list(db: DB, user: string, q: NoteListQuery) {
  const c = new Conditions(user, "n.");
  if (q.q) c.add("n.search_vector @@ websearch_to_tsquery('english'," + c.bind(q.q) + ")");
  if (q.categoryId) c.add("n.category_id=" + c.bind(q.categoryId));
  if (q.tagId)
    c.add(
      "EXISTS(SELECT 1 FROM note_tags nt WHERE nt.user_id=n.user_id AND nt.note_id=n.id AND nt.tag_id=" +
        c.bind(q.tagId) +
        ")",
    );
  const total = Number(
    (await db.query<{ count: string }>("SELECT count(*) FROM notes n WHERE " + c.where, c.values))
      .rows[0]!.count,
  );
  const sort = { updatedAt: "updated_at", createdAt: "created_at", title: "lower(title)" }[q.sort];
  const rows = (
    await db.query<Row>(
      "SELECT " +
        fields +
        " FROM notes n WHERE " +
        c.where +
        " ORDER BY " +
        sort +
        " " +
        q.order +
        " ,n.id LIMIT " +
        c.bind(q.pageSize) +
        " OFFSET " +
        c.bind((q.page - 1) * q.pageSize),
      c.values,
    )
  ).rows;
  return { items: rows.map(dates), page: q.page, pageSize: q.pageSize, total };
}
/** Inserts note fields; links are maintained in the same service transaction. */
export async function create(db: DB, user: string, input: NoteFields) {
  return (
    await db.query<{ id: string }>(
      "INSERT INTO notes(user_id,title,body,category_id) VALUES($1,$2,$3,$4) RETURNING id",
      [user, input.title, input.body, input.categoryId],
    )
  ).rows[0]!.id;
}
/** Updates a locked owned note without treating omitted values as null. */
export async function patch(db: DB, user: string, current: Note, input: NotePatch) {
  await db.query(
    "UPDATE notes SET title=$3,body=$4,category_id=$5,version=version+1,updated_at=now() WHERE user_id=$1 AND id=$2 AND version=$6",
    [
      user,
      current.id,
      input.title ?? current.title,
      input.body ?? current.body,
      input.categoryId === undefined ? current.categoryId : input.categoryId,
      input.version,
    ],
  );
}
/** Replaces links only when the caller explicitly supplies the tag list. */
export async function replaceTags(db: DB, user: string, id: string, tags: string[]) {
  await db.query("DELETE FROM note_tags WHERE user_id=$1 AND note_id=$2", [user, id]);
  if (tags.length)
    await db.query(
      "INSERT INTO note_tags(user_id,note_id,tag_id) SELECT $1,$2,unnest($3::uuid[])",
      [user, id, tags],
    );
}
/** Deletes a locked note using its owner and expected version. */
export async function remove(db: DB, user: string, id: string, version: number) {
  await db.query("DELETE FROM notes WHERE user_id=$1 AND id=$2 AND version=$3", [
    user,
    id,
    version,
  ]);
}
/** Retrieves the five best matching owned notes for the assistant. */
export async function searchOwnedNotes(db: DB, user: string, terms: string[]) {
  if (!terms.length) return [];
  const rows = (
    await db.query<Row>(
      "SELECT " +
        fields +
        " FROM notes n WHERE n.user_id=$1 AND n.search_vector @@ to_tsquery('english',$2) ORDER BY ts_rank_cd(n.search_vector,to_tsquery('english',$2)) DESC,n.updated_at DESC,n.id LIMIT 5",
      [user, terms.join(" | ")],
    )
  ).rows;
  return rows.map(dates);
}
