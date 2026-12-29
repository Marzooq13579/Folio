import type { Router } from "express";
import type { ModuleDependencies } from "../dependencies.js";
import { dashboardController } from "./controller.js";
/** Registers the protected dashboard. */
export function registerRoutes(router: Router, deps: ModuleDependencies) {
  router.get("/dashboard", dashboardController(deps));
}
