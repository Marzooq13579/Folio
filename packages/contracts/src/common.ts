import { z } from "zod";

export const idSchema = z.string().uuid();
export const versionSchema = z.number().int().positive();
export const timestampSchema = z.string().datetime();
export const dateSchema = z.string().date();
export const entitySchema = z
  .object({
    id: idSchema,
    version: versionSchema,
    createdAt: timestampSchema,
    updatedAt: timestampSchema,
  })
  .strict();

export const listQuerySchema = z
  .object({
    q: z.string().trim().max(120).default(""),
    page: z.coerce.number().int().min(1).max(1_000_000).default(1),
    pageSize: z.coerce.number().int().min(1).max(50).default(20),
    order: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict();

export const deleteQuerySchema = z
  .object({
    version: z.coerce.number().int().positive(),
  })
  .strict();

export const errorSchema = z
  .object({
    error: z
      .object({
        code: z.string(),
        message: z.string(),
        requestId: z.string(),
        fields: z.record(z.array(z.string())).optional(),
      })
      .strict(),
  })
  .strict();

export const healthSchema = z.object({ status: z.literal("ok") }).strict();

/** Wraps the supplied DTO schema in the common paginated response shape. */
export function pageSchema<T extends z.ZodTypeAny>(item: T) {
  return z
    .object({
      items: z.array(item),
      page: z.number().int().positive(),
      pageSize: z.number().int().positive(),
      total: z.number().int().nonnegative(),
    })
    .strict();
}

/** Rejects PATCH requests that contain only an optimistic-lock version. */
export function hasEditableFields(value: object): boolean {
  return Object.keys(value).some((key) => key !== "version");
}

export type ApiErrorBody = z.infer<typeof errorSchema>;
export type Health = z.infer<typeof healthSchema>;
export type Page<T> = { items: T[]; page: number; pageSize: number; total: number };
