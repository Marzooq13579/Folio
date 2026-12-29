import type { z } from "zod";
import { errorSchema } from "@folio/contracts";
export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "HttpError";
  }
}
/** Sends a same-origin request and reports a structured server error. */
async function send(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (init.body) headers.set("Content-Type", "application/json");
  const response = await fetch(path, { ...init, headers, credentials: "same-origin" });
  if (!response.ok) {
    const parsed = errorSchema.safeParse(await response.json().catch(() => null));
    throw new HttpError(
      response.status,
      parsed.success ? parsed.data.error.code : "HTTP_ERROR",
      parsed.success ? parsed.data.error.message : "Request failed.",
    );
  }
  return response;
}
/** Validates every JSON response using the shared DTO schema. */
export async function requestJson<T>(
  path: string,
  schema: z.ZodType<T>,
  init: RequestInit = {},
): Promise<T> {
  return schema.parse(await (await send(path, init)).json());
}
/** Issues a mutation with JSON content. */
export function mutate<T>(path: string, schema: z.ZodType<T>, method: string, body: unknown) {
  return requestJson(path, schema, { method, body: JSON.stringify(body) });
}
/** Handles deletes and logout without trying to parse a 204 body. */
export async function emptyRequest(path: string, method = "DELETE") {
  await send(path, { method });
}
/** Builds encoded list query parameters without undefined values. */
export function queryPath(path: string, filters: object) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(filters))
    if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
  return "/api/v1" + path + "?" + p;
}
export const api = "/api/v1";
