import type { Router } from "express";
import type { ModuleDependencies } from "../dependencies.js";
import { tasksController } from "./controller.js";
/** Registers task CRUD and list routes. */
export function registerRoutes(router: Router, deps: ModuleDependencies) {
  const c = tasksController(deps);
  router.get("/tasks", c.list);
  router.get("/tasks/:id", c.get);
  router.post("/tasks", c.create);
  router.patch("/tasks/:id", c.patch);
  router.delete("/tasks/:id", c.remove);
}
