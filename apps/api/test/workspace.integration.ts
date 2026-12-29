import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { randomUUID } from "node:crypto";
import { createPool } from "../src/db/pool.js";
import { loadConfig } from "../src/config.js";
import { createApp } from "../src/app.js";
import type { Excerpt } from "../src/modules/assistant/provider.js";
const url = process.env.DATABASE_URL_TEST;
if (!url || !new URL(url).pathname.endsWith("_test"))
  throw Error("Set DATABASE_URL_TEST to an isolated *_test DB");
const origin = "http://localhost:5173",
  config = loadConfig({ NODE_ENV: "test", DATABASE_URL: url, APP_ORIGIN: origin });
const pool = createPool(config),
  captured: Excerpt[][] = [];
const app = createApp({
  config,
  pool,
  model: {
    async answer(question, excerpts) {
      captured.push(excerpts);
      return {
        claims: question.includes("cost")
          ? []
          : question.includes("fake")
            ? [{ claim: "wrong", ref: "N9", quote: "bogus" }]
            : [{ claim: "Meet at Gate 3.", ref: "N1", quote: "Meet at Gate 3." }],
      };
    },
    async draftTask() {
      return {
        draft: {
          title: "Send report",
          description: "",
          status: "todo",
          priority: "high",
          dueDate: null,
        },
      };
    },
  },
});
const a = request.agent(app),
  b = request.agent(app);
const emails = ["a-" + randomUUID() + "@example.test", "b-" + randomUUID() + "@example.test"];
const credentials = (email: string) => ({ email, password: "safe_test_password" });
const post = (agent: typeof a, path: string, data: unknown) =>
  agent
    .post("/api/v1" + path)
    .set("Origin", origin)
    .send(data);
const patch = (agent: typeof a, path: string, data: unknown) =>
  agent
    .patch("/api/v1" + path)
    .set("Origin", origin)
    .send(data);
const get = (agent: typeof a, path: string) => agent.get("/api/v1" + path);
const del = (agent: typeof a, path: string) => agent.delete("/api/v1" + path).set("Origin", origin);
let aid: string, bid: string, noteId: string, taskId: string;
beforeAll(async () => {
  await pool.query("SELECT 1 FROM schema_migrations");
  const ar = await post(a, "/auth/register", credentials(emails[0]!)).expect(201);
  aid = ar.body.id;
  expect(ar.headers["set-cookie"][0]).toContain("HttpOnly");
  const br = await post(b, "/auth/register", credentials(emails[1]!)).expect(201);
  bid = br.body.id;
});
afterAll(async () => {
  await pool.query("DELETE FROM users WHERE email=ANY($1::text[])", [emails]);
  await pool.end();
});
describe.sequential("real PostgreSQL workspace", () => {
  it("enforces origin, session, duplicate email and login", async () => {
    await request(app).get("/api/v1/notes").expect(401);
    await request(app).post("/api/v1/auth/register").send(credentials(emails[0]!)).expect(403);
    await post(a, "/auth/register", credentials(emails[0]!)).expect(409);
    await get(a, "/auth/me").expect(200);
    await post(a, "/auth/login", credentials(emails[0]!)).expect(200);
    await post(a, "/auth/login", { ...credentials(emails[0]!), password: "wrongpassword" }).expect(
      401,
    );
  });
  it("validates taxonomy ownership and atomic note associations", async () => {
    const cat = (await post(a, "/categories", { name: "Training" }).expect(201)).body;
    const tag = (await post(a, "/tags", { name: "Race" }).expect(201)).body;
    const foreign = (await post(b, "/tags", { name: "Foreign" }).expect(201)).body;
    await post(a, "/notes", { title: "Bad", tagIds: [foreign.id] }).expect(404);
    const note = (
      await post(a, "/notes", {
        title: "Sunrise run",
        body: "Meet at Gate 3.",
        categoryId: cat.id,
        tagIds: [tag.id, tag.id],
      }).expect(201)
    ).body;
    noteId = note.id;
    expect(note.tagIds).toEqual([tag.id]);
    expect((await get(a, "/notes?q=sunrise&tagId=" + tag.id).expect(200)).body.total).toBe(1);
    await post(b, "/notes", { title: "Sunrise run", body: "Meet at Gate 9. Code ORCHID." }).expect(
      201,
    );
    await get(b, "/notes/" + noteId).expect(404);
    await patch(b, "/notes/" + noteId, { version: 1, title: "Steal" }).expect(404);
    await patch(a, "/notes/" + noteId, {
      version: 1,
      title: "Changed",
      tagIds: [foreign.id],
    }).expect(404);
    expect((await get(a, "/notes/" + noteId)).body.title).toBe("Sunrise run");
    await patch(a, "/notes/" + noteId, { version: 1, body: "Meet at Gate 3." }).expect(200);
    await patch(a, "/notes/" + noteId, { version: 1, title: "Stale" }).expect(409);
    await del(a, "/tags/" + tag.id + "?version=1").expect(204);
    const latest = (await get(a, "/notes/" + noteId)).body;
    expect(latest.tagIds).toEqual([]);
    expect(latest.version).toBe(3);
    await del(a, "/categories/" + cat.id + "?version=1").expect(204);
    expect((await get(a, "/notes/" + noteId)).body.categoryId).toBeNull();
  });
  it("filters dates and versions concurrent task writes", async () => {
    const t = (
      await post(a, "/tasks", {
        title: "Overdue training",
        priority: "high",
        dueDate: "2000-01-01",
      }).expect(201)
    ).body;
    taskId = t.id;
    await post(a, "/tasks", { title: "Completed", status: "done", dueDate: "2000-01-01" }).expect(
      201,
    );
    await post(a, "/tasks", { title: "Impossible", dueDate: "2026-02-30" }).expect(400);
    expect((await get(a, "/tasks?due=overdue").expect(200)).body.total).toBe(1);
    await get(b, "/tasks/" + taskId).expect(404);
    const replies = await Promise.all([
      patch(a, "/tasks/" + taskId, { version: 1, status: "in_progress" }),
      patch(a, "/tasks/" + taskId, { version: 1, description: "Updated" }),
    ]);
    expect(replies.map((r) => r.status).sort()).toEqual([200, 409]);
    const overview = (await get(a, "/dashboard").expect(200)).body;
    expect(overview.noteCount).toBe(1);
    expect(overview.overdueCount).toBe(1);
    const action = (await post(a, "/assistant/query", { mode: "overdue" }).expect(200)).body;
    expect(action.total).toBe(1);
    expect(action.sources[0].id).toBe(taskId);
    await patch(a, "/tasks/" + taskId, { version: 2, status: "done" }).expect(200);
    expect((await get(a, "/dashboard")).body.overdueCount).toBe(0);
  });
  it("grounds responses without cross-account excerpts and rejects fake refs", async () => {
    const answer = (
      await post(a, "/assistant/query", {
        mode: "ask",
        question: "Where does Sunrise run meet?",
      }).expect(200)
    ).body;
    expect(answer.sources[0].id).toBe(noteId);
    expect(JSON.stringify(captured)).not.toContain("ORCHID");
    expect(JSON.stringify(captured)).not.toContain(bid);
    const before = captured.length;
    expect(
      (await post(a, "/assistant/query", { mode: "ask", question: "ORCHID" })).body.outcome,
    ).toBe("insufficient_evidence");
    expect(captured.length).toBe(before);
    expect(
      (await post(a, "/assistant/query", { mode: "ask", question: "Sunrise cost" })).body.outcome,
    ).toBe("insufficient_evidence");
    expect(
      (await post(a, "/assistant/query", { mode: "ask", question: "Sunrise fake" })).body.outcome,
    ).toBe("insufficient_evidence");
  });
  it("separates model availability from task lookups", async () => {
    const noModel = createApp({ config, pool });
    const agent = request.agent(noModel);
    await post(agent, "/auth/login", credentials(emails[0]!)).expect(200);
    await post(agent, "/assistant/query", { mode: "ask", question: "Sunrise run" }).expect(503);
    await post(agent, "/assistant/query", { mode: "pending" }).expect(200);
    await post(agent, "/assistant/query", { mode: "summary" }).expect(503);
    await post(agent, "/assistant/query", { mode: "draftTask", question: "Send report" }).expect(
      503,
    );
  });
  it("summarizes only owned notes and creates tasks only after confirmation", async () => {
    const summary = (await post(a, "/assistant/query", { mode: "summary" }).expect(200)).body;
    expect(summary.total).toBe(1);
    expect(summary.sources[0].id).toBe(noteId);
    expect(JSON.stringify(captured.at(-1))).not.toContain("ORCHID");
    const before = (await get(a, "/tasks")).body.total;
    const response = (
      await post(a, "/assistant/query", {
        mode: "draftTask",
        question: "Send report, high priority",
      }).expect(200)
    ).body;
    expect(response.draft.title).toBe("Send report");
    expect((await get(a, "/tasks")).body.total).toBe(before);
    const task = (await post(a, "/tasks", response.draft).expect(201)).body;
    expect(task.title).toBe("Send report");
    await get(b, "/tasks/" + task.id).expect(404);
  });
  it("rejects expired sessions and revokes logout", async () => {
    await pool.query("UPDATE sessions SET expires_at=now()-interval '1 day' WHERE user_id=$1", [
      aid,
    ]);
    await get(a, "/auth/me").expect(401);
    await post(a, "/auth/login", credentials(emails[0]!)).expect(200);
    await post(a, "/auth/logout", {}).expect(204);
    await get(a, "/auth/me").expect(401);
  });
});
