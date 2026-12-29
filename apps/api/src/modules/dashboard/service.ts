import { noteListQuerySchema, taskListQuerySchema } from "@folio/contracts";
import type { ModuleDependencies } from "../dependencies.js";
import { today } from "../../db/query.js";
import { counts } from "./repository.js";
import { list as listNotes } from "../notes/repository.js";
import { listOwnedTasks } from "../tasks/service.js";
/** Combines overview totals and recent owned records. */
export async function dashboard(deps: ModuleDependencies, user: string) {
  const timeZone = deps.config.APP_TIME_ZONE,
    day = today(timeZone),
    pool = deps.pool!;
  // NULL due dates sort last, so discarding them preserves the first five dated deadlines.
  const [stats, notes, tasks] = await Promise.all([
    counts(pool, user, day),
    listNotes(pool, user, noteListQuerySchema.parse({ pageSize: 5 })),
    listOwnedTasks(
      pool,
      user,
      taskListQuerySchema.parse({ pageSize: 5, due: "pending", sort: "dueDate", order: "asc" }),
      day,
    ),
  ]);
  return {
    today: day,
    timeZone,
    ...stats,
    recentNotes: notes.items,
    upcomingTasks: tasks.items.filter((t) => t.dueDate !== null),
  };
}
