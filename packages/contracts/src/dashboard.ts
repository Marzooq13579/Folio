import { z } from "zod";
import { dateSchema } from "./common.js";
import { noteSchema } from "./notes.js";
import { taskSchema } from "./tasks.js";

export const dashboardSchema = z
  .object({
    today: dateSchema,
    timeZone: z.string(),
    noteCount: z.number().int().nonnegative(),
    pendingCount: z.number().int().nonnegative(),
    overdueCount: z.number().int().nonnegative(),
    dueTodayCount: z.number().int().nonnegative(),
    recentNotes: z.array(noteSchema).max(5),
    upcomingTasks: z.array(taskSchema).max(5),
  })
  .strict();

export type Dashboard = z.infer<typeof dashboardSchema>;
