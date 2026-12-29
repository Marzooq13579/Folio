import { randomUUID } from "node:crypto";
const origin = process.env.BASE_URL ?? "http://localhost:8080";
const deadline = Date.now() + 60000;
let ready = false;
while (Date.now() < deadline) {
  try {
    ready = (await fetch(origin + "/health/ready", { signal: AbortSignal.timeout(3000) })).ok;
    if (ready) break;
  } catch {
    /* startup */
  }
  await new Promise((r) => setTimeout(r, 1000));
}
if (!ready) throw Error("Readiness deadline exceeded");
let cookie = "";
/** Sends a stateful smoke request with a session cookie and matching Origin. */
async function request(path, method = "GET", body) {
  const response = await fetch(origin + "/api/v1" + path, {
    method,
    headers: { Origin: origin, Cookie: cookie, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw Error(method + " " + path + " failed: " + response.status);
  if (response.headers.get("set-cookie")) cookie = response.headers.get("set-cookie").split(";")[0];
  return response.status === 204 ? null : response.json();
}
const email = "smoke-" + randomUUID() + "@example.test";
await request("/auth/register", "POST", { email, password: randomUUID() });
const note = await request("/notes", "POST", { title: "Smoke test", body: "Synthetic smoke note" });
const found = await request("/notes/" + note.id);
if (found.title !== note.title) throw Error("Note mismatch");
await request("/notes/" + note.id + "?version=" + note.version, "DELETE");
await request("/auth/logout", "POST");
console.log("Readiness, register, create, retrieve, delete and logout passed");
