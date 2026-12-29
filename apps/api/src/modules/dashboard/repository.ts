import type { DB } from "../../db/query.js";
/** Returns scoped counts from a single SQL statement. */
export async function counts(db: DB, user: string, today: string) {
  return (
    await db.query<{
      noteCount: number;
      pendingCount: number;
      overdueCount: number;
      dueTodayCount: number;
    }>(
      'SELECT (SELECT count(*)::int FROM notes WHERE user_id=$1) AS "noteCount",count(*) FILTER(WHERE status<>\'done\')::int AS "pendingCount",count(*) FILTER(WHERE status<>\'done\' AND due_date<$2)::int AS "overdueCount",count(*) FILTER(WHERE status<>\'done\' AND due_date=$2)::int AS "dueTodayCount" FROM tasks WHERE user_id=$1',
      [user, today],
    )
  ).rows[0]!;
}
