import type { Router } from "express";
import type { ModuleDependencies } from "../dependencies.js";
import { taxonomyController } from "./controller.js";
/** Mounts category and tag CRUD on the protected router. */
export function registerRoutes(router: Router, deps: ModuleDependencies) {
  for (const kind of ["categories", "tags"] as const) {
    const c = taxonomyController(deps.pool!, kind),
      p = "/" + kind;
    router.get(p, c.list);
    router.post(p, c.create);
    router.patch(p + "/:id", c.patch);
    router.delete(p + "/:id", c.remove);
  }
}
