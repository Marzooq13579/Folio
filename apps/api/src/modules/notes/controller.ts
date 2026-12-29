import type { Pool } from "pg";
import {
  idSchema,
  deleteQuerySchema,
  noteCreateSchema,
  notePatchSchema,
  noteListQuerySchema,
} from "@folio/contracts";
import { asyncRoute, owner } from "../../middleware/http.js";
import { required } from "../../db/query.js";
import * as repo from "./repository.js";
import * as svc from "./service.js";
/** Validates note requests and serializes service results. */
export function notesController(pool: Pool) {
  return {
    list: asyncRoute(async (req, res) => {
      res.json(await repo.list(pool, owner(res), noteListQuerySchema.parse(req.query)));
    }),
    get: asyncRoute(async (req, res) => {
      res.json(required(await repo.get(pool, owner(res), idSchema.parse(req.params.id))));
    }),
    create: asyncRoute(async (req, res) => {
      res
        .status(201)
        .json(await svc.createNote(pool, owner(res), noteCreateSchema.parse(req.body)));
    }),
    patch: asyncRoute(async (req, res) => {
      res.json(
        await svc.patchNote(
          pool,
          owner(res),
          idSchema.parse(req.params.id),
          notePatchSchema.parse(req.body),
        ),
      );
    }),
    remove: asyncRoute(async (req, res) => {
      await svc.deleteNote(
        pool,
        owner(res),
        idSchema.parse(req.params.id),
        deleteQuerySchema.parse(req.query).version,
      );
      res.status(204).end();
    }),
  };
}
