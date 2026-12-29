import { z } from "zod";
import { idSchema, versionSchema } from "./common.js";

const nameSchema = z.string().trim().min(1).max(40);
export const taxonomyCreateSchema = z.object({ name: nameSchema }).strict();
export const taxonomyPatchSchema = taxonomyCreateSchema.extend({ version: versionSchema });
export const taxonomySchema = z
  .object({
    id: idSchema,
    name: nameSchema,
    version: versionSchema,
  })
  .strict();

export type TaxonomyItem = z.infer<typeof taxonomySchema>;
export type TaxonomyCreate = z.infer<typeof taxonomyCreateSchema>;
export type TaxonomyPatch = z.infer<typeof taxonomyPatchSchema>;
