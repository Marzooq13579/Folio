import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
export class ApiError extends Error {
  /** Controlled HTTP status and code. */
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}
/** Sanitizes validation, database constraint and unexpected errors. */
export const errorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }
  const requestId = res.locals.requestId;
  const send = (status: number, code: string, message: string, fields?: unknown) =>
    res.status(status).json({ error: { code, message, requestId, ...(fields ? { fields } : {}) } });
  if (err instanceof ApiError) {
    send(err.status, err.code, err.message);
    return;
  }
  if (err instanceof ZodError) {
    send(
      400,
      "VALIDATION_ERROR",
      err.issues.map((i) => i.path.join(".") + ": " + i.message).join("; "),
      err.flatten().fieldErrors,
    );
    return;
  }
  if (err instanceof SyntaxError && "status" in err && err.status === 400) {
    send(400, "INVALID_JSON", "Malformed JSON.");
    return;
  }
  if (err?.status === 413) {
    send(413, "PAYLOAD_TOO_LARGE", "Request is too large.");
    return;
  }
  if (err?.code === "23505") {
    send(409, "DUPLICATE", "An item with that name or email already exists.");
    return;
  }
  if (err?.code === "23503") {
    send(404, "NOT_FOUND", "Related item not found.");
    return;
  }
  if (err?.code === "23514") {
    send(400, "VALIDATION_ERROR", "A database constraint rejected the request.");
    return;
  }
  send(500, "INTERNAL_ERROR", "An unexpected error occurred.");
};
