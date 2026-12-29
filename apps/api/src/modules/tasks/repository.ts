import type { Task, TaskListQuery, TaskPatch } from "@folio/contracts";
import { Conditions, dates, type DB } from "../../db/query.js";
export type TaskFields = Pick<Task, "title" | "description" | "status" | "priority" | "dueDate">;
type Row = Omit<Task, "createdAt" | "updatedAt"> & { createdAt: Date; updatedAt: Date };
const fields =
  'id,title,description,status,priority,due_date::text AS "dueDate",version,created_at AS "createdAt",updated_at AS "updatedAt"';
/** Fetches one owned task, optionally locking it. */
export async function get(db: DB, user: string, id: string, lock = false) {
  const row = (
    await db.query<Row>(
      "SELECT " + fields + " FROM tasks WHERE user_id=$1 AND id=$2" + (lock ? " FOR UPDATE" : ""),
      [user, id],
    )
  ).rows[0];
  return row && dates(row);
}
/** Builds shared unfinished/overdue/today predicates. */
export function dueFilter(c: Conditions, due: TaskListQuery["due"], today: string) {
  if (due) {
    c.add("status<>'done'");
    if (due === "today") c.add("due_date=" + c.bind(today) + "::date");
    if (due === "overdue") c.add("due_date<" + c.bind(today) + "::date");
  }
}
/** Lists owned tasks with search, combined filters, deterministic ordering and pagination. */
export async function list(db: DB, user: string, q: TaskListQuery, today: string) {
  const c = new Conditions(user);
  if (q.q) c.add("search_vector @@ websearch_to_tsquery('english'," + c.bind(q.q) + ")");
  if (q.status) c.add("status=" + c.bind(q.status));
  if (q.priority) c.add("priority=" + c.bind(q.priority));
  dueFilter(c, q.due, today);
  const total = Number(
    (await db.query<{ count: string }>("SELECT count(*) FROM tasks WHERE " + c.where, c.values))
      .rows[0]!.count,
  );
  const sort = {
    updatedAt: "updated_at",
    dueDate: "due_date",
    priority: "CASE priority WHEN 'high' THEN 3 WHEN 'medium' THEN 2 ELSE 1 END",
    title: "lower(title)",
  }[q.sort];
  const rows = (
    await db.query<Row>(
      "SELECT " +
        fields +
        " FROM tasks WHERE " +
        c.where +
        " ORDER BY " +
        sort +
        " " +
        q.order +
        " NULLS LAST,id LIMIT " +
        c.bind(q.pageSize) +
        " OFFSET " +
        c.bind((q.page - 1) * q.pageSize),
      c.values,
    )
  ).rows;
  return { items: rows.map(dates), page: q.page, pageSize: q.pageSize, total };
}
/** Inserts one task and returns the DTO. */
export async function create(db: DB, user: string, input: TaskFields) {
  return dates(
    (
      await db.query<Row>(
        "INSERT INTO tasks(user_id,title,description,status,priority,due_date) VALUES($1,$2,$3,$4,$5,$6) RETURNING " +
          fields,
        [user, input.title, input.description, input.status, input.priority, input.dueDate],
      )
    ).rows[0]!,
  );
}
/** Updates a locked task with a version predicate. */
export async function patch(db: DB, user: string, current: Task, input: TaskPatch) {
  return dates(
    (
      await db.query<Row>(
        "UPDATE tasks SET title=$3,description=$4,status=$5,priority=$6,due_date=$7,version=version+1,updated_at=now() WHERE user_id=$1 AND id=$2 AND version=$8 RETURNING " +
          fields,
        [
          user,
          current.id,
          input.title ?? current.title,
          input.description ?? current.description,
          input.status ?? current.status,
          input.priority ?? current.priority,
          input.dueDate === undefined ? current.dueDate : input.dueDate,
          input.version,
        ],
      )
    ).rows[0]!,
  );
}
/** Removes only the expected owned version. */
export async function remove(db: DB, user: string, id: string, version: number) {
  await db.query("DELETE FROM tasks WHERE user_id=$1 AND id=$2 AND version=$3", [
    user,
    id,
    version,
  ]);
}
