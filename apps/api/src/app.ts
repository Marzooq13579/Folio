import express from "express";
import cookieParser from "cookie-parser";
import swaggerUi from "swagger-ui-express";
import { pino } from "pino";
import type { ModuleDependencies } from "./modules/dependencies.js";
import { requestId } from "./middleware/request-id.js";
import { ApiError, errorHandler } from "./middleware/errors.js";
import { originGuard } from "./middleware/origin.js";
import { sessionMiddleware } from "./middleware/session.js";
import { healthRoutes } from "./modules/health/routes.js";
import { createOpenApiDocument } from "./openapi.js";
import { modelConfigured } from "./config.js";
import { registerRoutes as auth } from "./modules/auth/routes.js";
import { registerRoutes as taxonomy } from "./modules/taxonomy/routes.js";
import { registerRoutes as notes } from "./modules/notes/routes.js";
import { registerRoutes as tasks } from "./modules/tasks/routes.js";
import { registerRoutes as dashboard } from "./modules/dashboard/routes.js";
import { registerRoutes as assistant } from "./modules/assistant/routes.js";
/** Assembles the app without binding a listener, with public and protected routes separated. */
export function createApp(deps: ModuleDependencies) {
  const app = express(),
    logger = pino({ level: deps.config.NODE_ENV === "test" ? "silent" : deps.config.LOG_LEVEL });
  app.disable("x-powered-by");
  app.set("trust proxy", deps.config.TRUST_PROXY_HOPS);
  app.use(requestId);
  app.use((req, res, next) => {
    const start = Date.now();
    res.on("finish", () => {
      const fields = {
        requestId: res.locals.requestId,
        method: req.method,
        route: req.route?.path ?? "unmatched",
        status: res.statusCode,
        durationMs: Date.now() - start,
      };
      if (res.statusCode >= 500) logger.error(fields, "request failed");
      else logger.info(fields, "request");
    });
    next();
  });
  app.use(express.json({ limit: "256kb" }));
  app.use(cookieParser());
  app.use("/health", healthRoutes());
  app.get("/health/ready", async (_req, res) => {
    try {
      if (!deps.pool || deps.draining?.()) throw Error();
      await deps.pool.query("SELECT 1");
      res.json({ status: "ok", modelConfigured: modelConfigured(deps.config) });
    } catch {
      res.status(503).json({ status: "unready" });
    }
  });
  const openapi = createOpenApiDocument();
  app.get("/api/openapi.json", (_req, res) => res.json(openapi));
  app.use("/api/docs", swaggerUi.serve, swaggerUi.setup(openapi));
  const router = express.Router();
  router.use(originGuard(deps.config.APP_ORIGIN));
  if (deps.pool) {
    auth(router, deps);
    router.use(sessionMiddleware(deps.pool));
    [taxonomy, notes, tasks, dashboard, assistant].forEach((register) => register(router, deps));
  } else
    router.use((_req, _res, next) =>
      next(new ApiError(503, "DATABASE_UNAVAILABLE", "Database is unavailable.")),
    );
  app.use(
    "/api/v1",
    (_req, res, next) => {
      res.setHeader("Cache-Control", "no-store");
      next();
    },
    router,
  );
  app.use((_req, _res, next) => next(new ApiError(404, "NOT_FOUND", "Route not found.")));
  app.use(errorHandler);
  return app;
}
