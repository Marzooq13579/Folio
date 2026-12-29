import type { ModuleDependencies } from "../dependencies.js";
import {
  idSchema,
  deleteQuerySchema,
  taskCreateSchema,
  taskPatchSchema,
  taskListQuerySchema,
} from "@folio/contracts";
import { asyncRoute, owner } from "../../middleware/http.js";
import { required, today } from "../../db/query.js";
import * as repo from "./repository.js";
import * as svc from "./service.js";
/** Validates task requests and resolves calendar dates in the configured timezone. */
export function tasksController(deps: ModuleDependencies) {
  const pool = deps.pool!;
  return {
    list: asyncRoute(async (req, res) => {
      res.json(
        await repo.list(
          pool,
          owner(res),
          taskListQuerySchema.parse(req.query),
          today(deps.config.APP_TIME_ZONE),
        ),
      );
    }),
    get: asyncRoute(async (req, res) => {
      res.json(required(await repo.get(pool, owner(res), idSchema.parse(req.params.id))));
    }),
    create: asyncRoute(async (req, res) => {
      res.status(201).json(await repo.create(pool, owner(res), taskCreateSchema.parse(req.body)));
    }),
    patch: asyncRoute(async (req, res) => {
      res.json(
        await svc.patchTask(
          pool,
          owner(res),
          idSchema.parse(req.params.id),
          taskPatchSchema.parse(req.body),
        ),
      );
    }),
    remove: asyncRoute(async (req, res) => {
      await svc.deleteTask(
        pool,
        owner(res),
        idSchema.parse(req.params.id),
        deleteQuerySchema.parse(req.query).version,
      );
      res.status(204).end();
    }),
  };
}
