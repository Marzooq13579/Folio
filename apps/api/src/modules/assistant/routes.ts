import type { Router } from "express";
import rateLimit from "express-rate-limit";
import type { ModuleDependencies } from "../dependencies.js";
import { assistantController } from "./controller.js";
/** Applies per-user throttling before calling the assistant. */
export function registerRoutes(router: Router, deps: ModuleDependencies) {
  router.post(
    "/assistant/query",
    rateLimit({
      windowMs: 60_000,
      limit: 12,
      keyGenerator: (_req, res) => (res.locals.user as { id: string }).id,
      standardHeaders: true,
      legacyHeaders: false,
      handler: (_req, res) => {
        res.status(429).json({
          error: {
            code: "RATE_LIMIT",
            message: "Try again shortly.",
            requestId: res.locals.requestId,
          },
        });
      },
    }),
    assistantController(deps),
  );
}
