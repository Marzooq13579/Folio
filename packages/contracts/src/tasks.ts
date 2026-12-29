import { z } from "zod";
import {
  dateSchema,
  entitySchema,
  hasEditableFields,
  listQuerySchema,
  pageSchema,
  versionSchema,
} from "./common.js";

export const taskStatusSchema = z.enum(["todo", "in_progress", "done"]);
export const taskPrioritySchema = z.enum(["low", "medium", "high"]);
const editableTask = z
  .object({
    title: z.string().trim().min(1).max(160),
    description: z.string().max(4000),
    status: taskStatusSchema,
    priority: taskPrioritySchema,
    dueDate: dateSchema.nullable(),
  })
  .strict();

export const taskCreateSchema = editableTask.extend({
  description: editableTask.shape.description.default(""),
  status: taskStatusSchema.default("todo"),
  priority: taskPrioritySchema.default("medium"),
  dueDate: editableTask.shape.dueDate.default(null),
});
export const taskPatchSchema = editableTask
  .partial()
  .extend({ version: versionSchema })
  .refine(hasEditableFields, "At least one editable field is required");
export const taskSchema = entitySchema.merge(editableTask);
export const taskListQuerySchema = listQuerySchema.extend({
  sort: z.enum(["updatedAt", "dueDate", "priority", "title"]).default("updatedAt"),
  status: taskStatusSchema.optional(),
  priority: taskPrioritySchema.optional(),
  due: z.enum(["overdue", "today", "pending"]).optional(),
});
export const taskPageSchema = pageSchema(taskSchema);

export type Task = z.infer<typeof taskSchema>;
export type TaskCreate = z.input<typeof taskCreateSchema>;
export type TaskPatch = z.infer<typeof taskPatchSchema>;
export type TaskListQuery = z.infer<typeof taskListQuerySchema>;
export type TaskStatus = z.infer<typeof taskStatusSchema>;
export type TaskPriority = z.infer<typeof taskPrioritySchema>;
