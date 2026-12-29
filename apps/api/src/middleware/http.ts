import type { Request, Response, NextFunction, RequestHandler } from "express";
import type { User } from "@folio/contracts";
import { ApiError } from "./errors.js";

/** Forwards rejected async Express 4 handlers to the error middleware. */
export function asyncRoute(
  handler: (req: Request, res: Response, next: NextFunction) => Promise<unknown>,
): RequestHandler {
  return (req, res, next) => {
    void handler(req, res, next).catch(next);
  };
}
/** Returns the session owner installed by the authentication middleware. */
export function owner(res: Response): string {
  return (res.locals.user as User).id;
}
/** Distinguishes missing owned objects from optimistic-concurrency conflicts. */
export function assertVersion<T extends { version: number }>(
  item: T | undefined,
  version: number,
): T {
  if (!item) throw new ApiError(404, "NOT_FOUND", "Item not found.");
  if (item.version !== version)
    throw new ApiError(
      409,
      "VERSION_CONFLICT",
      "This item changed. Reload the latest version before retrying.",
    );
  return item;
}
