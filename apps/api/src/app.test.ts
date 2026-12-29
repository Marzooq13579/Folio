import { describe, expect, it } from "vitest";
import request from "supertest";
import { healthSchema } from "@folio/contracts";
import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
const app = createApp({ config: loadConfig({ NODE_ENV: "test" }) });
describe("API foundation", () => {
  it("returns shared liveness and a correlation header", async () => {
    const r = await request(app).get("/health/live").expect(200);
    expect(healthSchema.parse(r.body)).toEqual({ status: "ok" });
    expect(r.headers["x-request-id"]).toBeTruthy();
  });
  it("reports missing database as unready", async () => {
    await request(app).get("/health/ready").expect(503);
    await request(app).get("/api/v1/notes").expect(503);
  });
  it("returns a structured 404", async () => {
    const r = await request(app).get("/unknown").expect(404);
    expect(r.body.error.requestId).toBe(r.headers["x-request-id"]);
  });
  it("publishes CRUD and assistant schemas", async () => {
    const r = await request(app).get("/api/openapi.json").expect(200);
    expect(r.body.paths["/api/v1/notes"].post).toBeDefined();
    expect(r.body.paths["/api/v1/assistant/query"].post).toBeDefined();
  });
});
