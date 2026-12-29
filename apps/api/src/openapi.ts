import {
  OpenAPIRegistry,
  OpenApiGeneratorV3,
  extendZodWithOpenApi,
} from "@asteasolutions/zod-to-openapi";
import * as c from "@folio/contracts";
import { z } from "zod";
extendZodWithOpenApi(z);
/** Generates OpenAPI from the same schemas that validate HTTP requests. */
export function createOpenApiDocument() {
  const r = new OpenAPIRegistry();
  r.registerComponent("securitySchemes", "session", {
    type: "apiKey",
    in: "cookie",
    name: "folio_session",
  });
  const json = (schema: z.ZodTypeAny) => ({ "application/json": { schema } });
  const errors = Object.fromEntries(
    [400, 401, 403, 404, 409, 429, 503, 500].map((code) => [
      code,
      { description: "Request error", content: json(c.errorSchema) },
    ]),
  );
  function add(
    method: "get" | "post" | "patch" | "delete",
    path: string,
    summary: string,
    output?: z.ZodTypeAny,
    input?: z.ZodTypeAny,
    query?: z.AnyZodObject,
    publicRoute = false,
  ) {
    const params = path.includes("{id}") ? z.object({ id: c.idSchema }) : undefined;
    const status =
      method === "delete" || path.endsWith("/logout")
        ? 204
        : method === "post" && !path.endsWith("/login") && !path.endsWith("/query")
          ? 201
          : 200;
    r.registerPath({
      method,
      path,
      summary,
      security: publicRoute ? [] : [{ session: [] }],
      request: {
        params,
        query,
        body: input ? { content: json(input), required: true } : undefined,
      },
      responses: {
        ...errors,
        [status]: { description: "Success", ...(output ? { content: json(output) } : {}) },
      },
    });
  }
  add("get", "/health/live", "Liveness", c.healthSchema, undefined, undefined, true);
  add(
    "get",
    "/health/ready",
    "Database readiness",
    z.object({ status: z.string(), modelConfigured: z.boolean() }),
    undefined,
    undefined,
    true,
  );
  const base = "/api/v1";
  for (const endpoint of ["register", "login"])
    add(
      "post",
      base + "/auth/" + endpoint,
      endpoint,
      c.userSchema,
      c.credentialsSchema,
      undefined,
      true,
    );
  add("get", base + "/auth/me", "Current session", c.userSchema);
  add("post", base + "/auth/logout", "Revoke session");
  for (const [name, item, create, patch, page, query] of [
    [
      "notes",
      c.noteSchema,
      c.noteCreateSchema,
      c.notePatchSchema,
      c.notePageSchema,
      c.noteListQuerySchema,
    ],
    [
      "tasks",
      c.taskSchema,
      c.taskCreateSchema,
      c.taskPatchSchema,
      c.taskPageSchema,
      c.taskListQuerySchema,
    ],
  ] as const) {
    const p = base + "/" + name;
    add("get", p, "List " + name, page, undefined, query);
    add("get", p + "/{id}", "Get " + name, item);
    add("post", p, "Create " + name, item, create);
    add("patch", p + "/{id}", "Update " + name, item, patch);
    add("delete", p + "/{id}", "Delete " + name, undefined, undefined, c.deleteQuerySchema);
  }
  for (const name of ["categories", "tags"]) {
    const p = base + "/" + name;
    add("get", p, "List " + name, z.array(c.taxonomySchema));
    add("post", p, "Create " + name, c.taxonomySchema, c.taxonomyCreateSchema);
    add("patch", p + "/{id}", "Rename " + name, c.taxonomySchema, c.taxonomyPatchSchema);
    add("delete", p + "/{id}", "Delete " + name, undefined, undefined, c.deleteQuerySchema);
  }
  add("get", base + "/dashboard", "Workspace overview", c.dashboardSchema);
  add(
    "post",
    base + "/assistant/query",
    "Grounded assistant",
    c.assistantResponseSchema,
    c.assistantQuerySchema,
  );
  return new OpenApiGeneratorV3(r.definitions).generateDocument({
    openapi: "3.0.3",
    info: {
      title: "Folio API",
      version: "1.0.0",
      description:
        "Session cookie authentication. Unsafe requests require Origin matching APP_ORIGIN.",
    },
  });
}
