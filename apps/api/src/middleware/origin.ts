import type { RequestHandler } from "express";
import { ApiError } from "./errors.js";

/** Rejects unsafe cross-origin requests, including authentication writes. */
export function originGuard(origin: string): RequestHandler {
  return (req, _res, next) => {
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method) && req.get("Origin") !== origin) {
      next(new ApiError(403, "ORIGIN_REJECTED", "Request origin is not allowed."));
    } else next();
  };
}
