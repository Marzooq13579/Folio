import type { Pool } from "pg";
import {
  taxonomyCreateSchema,
  taxonomyPatchSchema,
  idSchema,
  deleteQuerySchema,
} from "@folio/contracts";
import { asyncRoute, owner } from "../../middleware/http.js";
import * as repo from "./repository.js";
import { changeLabel } from "./service.js";
/** Maps taxonomy requests to validated service operations. */
export function taxonomyController(pool: Pool, kind: repo.Taxonomy) {
  return {
    list: asyncRoute(async (_req, res) => {
      res.json(await repo.list(pool, owner(res), kind));
    }),
    create: asyncRoute(async (req, res) => {
      res
        .status(201)
        .json(await repo.create(pool, owner(res), kind, taxonomyCreateSchema.parse(req.body).name));
    }),
    patch: asyncRoute(async (req, res) => {
      const input = taxonomyPatchSchema.parse(req.body);
      res.json(
        await changeLabel(
          pool,
          owner(res),
          kind,
          idSchema.parse(req.params.id),
          input.version,
          input.name,
        ),
      );
    }),
    remove: asyncRoute(async (req, res) => {
      await changeLabel(
        pool,
        owner(res),
        kind,
        idSchema.parse(req.params.id),
        deleteQuerySchema.parse(req.query).version,
      );
      res.status(204).end();
    }),
  };
}
