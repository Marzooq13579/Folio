import { asyncRoute, owner } from "../../middleware/http.js";
import type { ModuleDependencies } from "../dependencies.js";
import { dashboard } from "./service.js";
/** Serves the current account's overview. */
export function dashboardController(deps: ModuleDependencies) {
  return asyncRoute(async (_req, res) => {
    res.json(await dashboard(deps, owner(res)));
  });
}
