import type { Router } from "express";
import rateLimit from "express-rate-limit";
import { authController } from "./controller.js";
import { sessionMiddleware } from "../../middleware/session.js";
import type { ModuleDependencies } from "../dependencies.js";

/** Registers public credentials endpoints and authenticated session endpoints. */
export function registerRoutes(router: Router, deps: ModuleDependencies) {
  const c = authController(deps);
  const limit = rateLimit({
    windowMs: 60_000,
    limit: 20,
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
  });
  router.post("/auth/register", limit, c.register);
  router.post("/auth/login", limit, c.login);
  router.get("/auth/me", sessionMiddleware(deps.pool!), c.me);
  router.post("/auth/logout", c.logout);
}
