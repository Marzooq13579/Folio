import { Router } from "express";
import { live } from "./controller.js";

/** Exposes the process liveness endpoint under /health. */
export function healthRoutes(): Router {
  const router = Router();
  router.get("/live", live);
  return router;
}
