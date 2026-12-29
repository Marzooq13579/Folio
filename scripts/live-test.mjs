import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const base = process.env.BASE_URL ?? "http://localhost:8080";
const requireAI = process.argv.includes("--require-ai");
/** Makes cookie-authenticated requests against the deployed app, with explicit expected status. */
function client() {
  let cookie = "";
  return async (path, method = "GET", body, status = 200) => {
    const res = await fetch(base + path, {
      method,
      headers: { Origin: base, Cookie: cookie, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(45000),
    });
    const set = res.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    const data = res.status === 204 ? null : await res.json();
    assert.equal(
      res.status,
      status,
      method + " " + path + ": " + (data?.error?.code ?? res.status),
    );
    return data;
  };
}
const a = client(),
  b = client(),
  anonymous = client(),
  v = "/api/v1";
const cleanup = [];
/** Reports independent AI scenarios without hiding later checks after a provider failure. */
async function checkAI(name, run) {
  try {
    if ((await run()) === false) return false;
    console.log("PASS:", name);
    return true;
  } catch (error) {
    console.error("FAIL:", name, error.message);
    process.exitCode = 1;
    return false;
  }
}
/** Keeps successful synthetic writes identifiable and removes them after the test. */
async function create(account, path, body) {
  const record = await account(v + path, "POST", body, 201);
  cleanup.push(async () => {
    const current = ["/categories", "/tags"].includes(path)
      ? (await account(v + path)).find((item) => item.id === record.id)
      : await account(v + path + "/" + record.id);
    await account(
      v + path + "/" + record.id + "?version=" + current.version,
      "DELETE",
      undefined,
      204,
    );
  });
  return record;
}
/** Checks core flows and real Gemini, with explicit optional handling of missing credentials. */
async function run() {
  assert.equal((await a("/health/ready")).status, "ok");
  assert.ok((await a("/api/openapi.json")).paths);
  await anonymous(v + "/notes", "GET", undefined, 401);
  const creds = () => ({ email: "live-" + randomUUID() + "@example.test", password: randomUUID() });
  await a(v + "/auth/register", "POST", creds(), 201);
  await b(v + "/auth/register", "POST", creds(), 201);
  const category = await create(a, "/categories", { name: "Live training" });
  const tag = await create(a, "/tags", { name: "Live race" });
  const note = await create(a, "/notes", {
    title: "Sunrise run",
    body: "Meet at Gate 3. Bring water.",
    categoryId: category.id,
    tagIds: [tag.id],
  });
  await create(b, "/notes", { title: "Sunrise run", body: "Meet at Gate 9. Code ORCHID." });
  assert.equal((await a(v + "/notes?q=Sunrise&tagId=" + tag.id)).total, 1);
  await b(v + "/notes/" + note.id, "GET", undefined, 404);
  await a(v + "/notes/" + note.id, "PATCH", {
    version: note.version,
    body: "Meet at Gate 3. Bring water.",
  });
  await a(v + "/notes/" + note.id, "PATCH", { version: note.version, title: "Stale" }, 409);
  const task = await create(a, "/tasks", {
    title: "Live training task",
    priority: "high",
    dueDate: "2000-01-01",
  });
  await b(v + "/tasks/" + task.id, "GET", undefined, 404);
  assert.equal((await a(v + "/tasks?due=overdue")).total, 1);
  const overdue = await a(v + "/assistant/query", "POST", { mode: "overdue" });
  assert.equal(overdue.total, 1);
  assert.equal(overdue.sources[0].id, task.id);
  assert.equal((await a(v + "/dashboard")).noteCount, 1);
  const other = await a(v + "/assistant/query", "POST", { mode: "ask", question: "ORCHID" });
  assert.equal(other.outcome, "insufficient_evidence");
  console.log(
    "PASS: readiness, OpenAPI, auth, taxonomy, notes, search, ownership, optimistic concurrency, tasks, dashboard, deterministic assistant",
  );
  let skipped = false;
  await checkAI("live Gemini grounded Q&A and citations", async () => {
    let answer;
    try {
      answer = await a(v + "/assistant/query", "POST", {
        mode: "ask",
        question: "Where does the Sunrise run meet?",
      });
    } catch (err) {
      if (!requireAI && String(err).includes("MODEL_UNAVAILABLE")) {
        skipped = true;
        console.log("SKIP: live Gemini unavailable; use --require-ai to require it");
        return false;
      }
      throw err;
    }
    assert.equal(answer.outcome, "answered");
    assert.match(answer.answer, /Gate 3/i);
    assert.ok(
      answer.sources.length &&
        answer.sources.every(
          (s) => s.id === note.id && (note.title + "\n" + note.body).includes(s.quote),
        ),
    );
  });
  if (skipped) return;
  await checkAI("unsupported query abstention", async () => {
    assert.equal(
      (
        await a(v + "/assistant/query", "POST", {
          mode: "ask",
          question: "What is the Sunrise run registration cost?",
        })
      ).outcome,
      "insufficient_evidence",
    );
  });
  await checkAI("grounded summary", async () => {
    const summary = await a(v + "/assistant/query", "POST", { mode: "summary" });
    assert.equal(summary.total, 1);
    assert.equal(summary.outcome, "answered");
    assert.ok(summary.sources.length && summary.sources.every((s) => s.id === note.id));
  });
  await checkAI("task draft and explicit creation", async () => {
    const before = (await a(v + "/tasks")).total;
    const draft = await a(v + "/assistant/query", "POST", {
      mode: "draftTask",
      question: "Create a high-priority task to send the report on 2030-01-15.",
    });
    assert.equal(draft.outcome, "answered");
    assert.match(draft.draft.title, /report/i);
    assert.equal(draft.draft.priority, "high");
    assert.equal(draft.draft.dueDate, "2030-01-15");
    assert.equal((await a(v + "/tasks")).total, before);
    await create(a, "/tasks", draft.draft);
    assert.equal((await a(v + "/tasks")).total, before + 1);
  });
}
try {
  await run();
} finally {
  let cleanupFailed = false;
  for (const remove of cleanup.reverse())
    try {
      await remove();
    } catch (err) {
      cleanupFailed = true;
      console.error("Cleanup failed:", err.message);
    }
  for (const account of [a, b])
    try {
      await account(v + "/auth/logout", "POST", {}, 204);
    } catch {
      /* account may not exist */
    }
  if (cleanupFailed) process.exitCode = 1;
}
