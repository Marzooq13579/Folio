import { z } from "zod";
import { idSchema } from "./common.js";
import { taskSchema } from "./tasks.js";

export const assistantQuerySchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("ask"), question: z.string().trim().min(1).max(500) }).strict(),
  z.object({ mode: z.literal("pending") }).strict(),
  z.object({ mode: z.literal("overdue") }).strict(),
  z.object({ mode: z.literal("summary") }).strict(),
  z.object({ mode: z.literal("draftTask"), question: z.string().trim().min(1).max(500) }).strict(),
]);
export const taskDraftSchema = taskSchema
  .pick({ title: true, description: true, status: true, priority: true, dueDate: true })
  .strict();
export const assistantSourceSchema = z
  .object({
    ref: z.string(),
    kind: z.enum(["note", "task"]),
    id: idSchema,
    title: z.string(),
    quote: z.string(),
  })
  .strict();
export const assistantResponseSchema = z
  .object({
    outcome: z.enum(["answered", "insufficient_evidence"]),
    answer: z.string(),
    sources: z.array(assistantSourceSchema),
    total: z.number().int().nonnegative().optional(),
    draft: taskDraftSchema.optional(),
  })
  .strict();

export type AssistantQuery = z.infer<typeof assistantQuerySchema>;
export type AssistantResponse = z.infer<typeof assistantResponseSchema>;
