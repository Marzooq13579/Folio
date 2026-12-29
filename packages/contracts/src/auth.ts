import { z } from "zod";
import { idSchema } from "./common.js";

export const credentialsSchema = z
  .object({
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email("Enter a valid email address.")
      .max(254, "Email address must be at most 254 characters."),
    password: z
      .string()
      .min(10, "Password must be at least 10 characters.")
      .max(128, "Password must be at most 128 characters."),
  })
  .strict();

export const userSchema = z
  .object({
    id: idSchema,
    email: z.string().email(),
  })
  .strict();

export type Credentials = z.infer<typeof credentialsSchema>;
export type User = z.infer<typeof userSchema>;
