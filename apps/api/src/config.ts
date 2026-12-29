import { z } from "zod";
const configSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_ORIGIN: z.string().url().default("http://localhost:5173"),
  APP_TIME_ZONE: z
    .string()
    .default("Asia/Kolkata")
    .refine((v) => {
      try {
        new Intl.DateTimeFormat("en", { timeZone: v });
        return true;
      } catch {
        return false;
      }
    }),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  DATABASE_URL: z.string().url().optional(),
  GEMINI_API_KEY: z.string().trim().optional(),
  GEMINI_MODEL: z.string().trim().min(1).default("gemini-3.5-flash"),
  GOOGLE_CLOUD_PROJECT: z.string().trim().optional(),
  GOOGLE_CLOUD_LOCATION: z.string().trim().optional(),
  GOOGLE_API_KEY: z.string().trim().optional(),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
});
export type Config = z.infer<typeof configSchema>;
/** Validates runtime environment once. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return configSchema.parse(env);
}
/** Reports whether an unambiguous Gemini authentication configuration is supplied, not whether credentials work. */
export function modelConfigured(config: Config): boolean {
  return !!(config.GEMINI_API_KEY || (!config.GOOGLE_API_KEY && config.GOOGLE_CLOUD_PROJECT));
}
