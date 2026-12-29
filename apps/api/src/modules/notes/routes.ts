import type { Router } from "express";
import type { ModuleDependencies } from "../dependencies.js";
import { notesController } from "./controller.js";
/** Registers protected note CRUD endpoints. */
export function registerRoutes(router: Router, deps: ModuleDependencies) {
  const c = notesController(deps.pool!);
  router.get("/notes", c.list);
  router.get("/notes/:id", c.get);
  router.post("/notes", c.create);
  router.patch("/notes/:id", c.patch);
  router.delete("/notes/:id", c.remove);
}
