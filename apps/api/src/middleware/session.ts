import type { Request, RequestHandler } from "express";
import type { User } from "@folio/contracts";
import type { Pool } from "pg";
import { findSession } from "../modules/auth/repository.js";
import { ApiError } from "./errors.js";
import { asyncRoute } from "./http.js";
export interface AuthenticatedRequest extends Request {
  user: User;
}

/** Resolves the opaque cookie server-side; never trusts user IDs in a request. */
export function sessionMiddleware(pool: Pool): RequestHandler {
  return asyncRoute(async (req, res, next) => {
    const user = await findSession(pool, req.cookies?.folio_session);
    if (!user) throw new ApiError(401, "UNAUTHENTICATED", "Please sign in.");
    res.locals.user = user;
    next();
  });
}
