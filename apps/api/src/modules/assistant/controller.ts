import { assistantQuerySchema } from "@folio/contracts";
import { asyncRoute, owner } from "../../middleware/http.js";
import type { ModuleDependencies } from "../dependencies.js";
import { ask } from "./service.js";
import { createModel } from "./provider.js";
/** Validates the assistant's explicit operation before dispatch. */
export function assistantController(deps: ModuleDependencies) {
  // Reuse one lazy provider per app instance; task actions never initialize its transport.
  const runtimeDeps = { ...deps, model: deps.model ?? createModel(deps.config) };
  return asyncRoute(async (req, res) => {
    res.json(await ask(runtimeDeps, owner(res), assistantQuerySchema.parse(req.body)));
  });
}
