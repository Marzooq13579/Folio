import { z } from "zod";
import {
  entitySchema,
  hasEditableFields,
  idSchema,
  listQuerySchema,
  pageSchema,
  versionSchema,
} from "./common.js";

const editableNote = z
  .object({
    title: z.string().trim().min(1).max(160),
    body: z.string().max(30_000),
    categoryId: idSchema.nullable(),
    tagIds: z
      .array(idSchema)
      .max(20)
      .transform((ids) => [...new Set(ids)]),
  })
  .strict();

export const noteCreateSchema = editableNote.extend({
  body: editableNote.shape.body.default(""),
  categoryId: editableNote.shape.categoryId.default(null),
  tagIds: editableNote.shape.tagIds.default([]),
});
export const notePatchSchema = editableNote
  .partial()
  .extend({ version: versionSchema })
  .refine(hasEditableFields, "At least one editable field is required");
export const noteSchema = entitySchema.merge(editableNote);
export const noteListQuerySchema = listQuerySchema.extend({
  sort: z.enum(["updatedAt", "createdAt", "title"]).default("updatedAt"),
  categoryId: idSchema.optional(),
  tagId: idSchema.optional(),
});
export const notePageSchema = pageSchema(noteSchema);

export type Note = z.infer<typeof noteSchema>;
export type NoteCreate = z.input<typeof noteCreateSchema>;
export type NotePatch = z.infer<typeof notePatchSchema>;
export type NoteListQuery = z.infer<typeof noteListQuerySchema>;
