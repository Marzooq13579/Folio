import type { RequestHandler } from "express";
import { getLiveness } from "./service.js";

/** Serializes the service result as the liveness HTTP response. */
export const live: RequestHandler = (_req, res) => {
  res.status(200).json(getLiveness());
};
