import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";

const runId = randomUUID().slice(0, 8);
const project = "folio-rehearsal-" + runId;
const images = {
  apiOld: "folio-api:" + project + "-v1",
  webOld: "folio-web:" + project + "-v1",
  apiNew: "folio-api:" + project + "-v2",
  webNew: "folio-web:" + project + "-v2",
};
const tags = [];
/** Reserves an available localhost port for the isolated release stack. */
async function availablePort() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const port = server.address().port;
  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  return port;
}
const port = await availablePort(),
  base = "http://localhost:" + port;
const env = {
  ...process.env,
  WEB_PORT: String(port),
  APP_ORIGIN: base,
  POSTGRES_DB: "folio_rehearsal",
  POSTGRES_USER: "folio",
  POSTGRES_PASSWORD: randomUUID(),
  GEMINI_API_KEY: "",
  GOOGLE_CLOUD_PROJECT: "",
  API_IMAGE: images.apiOld,
  WEB_IMAGE: images.webOld,
};
const composeArgs = [
  "compose",
  "--project-name",
  project,
  "--env-file",
  ".env.example",
  "-f",
  "compose.prod.yaml",
];
/** Executes only explicit, isolated Docker operations; never passes shell-built commands. */
function docker(args, input) {
  const result = spawnSync("docker", args, {
    env,
    stdio: input === undefined ? "inherit" : ["pipe", "inherit", "inherit"],
    input,
    encoding: "utf8",
  });
  if (result.error || result.status !== 0)
    throw Error(
      "Docker command failed: " +
        args.slice(0, 2).join(" ") +
        ": " +
        (result.error?.message ?? result.status),
    );
}
/** Waits for real HTTP readiness after a container or image change. */
async function ready() {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(base + "/health/ready", { signal: AbortSignal.timeout(2000) });
      if (res.ok) return;
    } catch {
      /* starting */
    }
    await delay(1000);
  }
  throw Error("Release readiness timed out");
}
let cookie = "";
/** Sends a synthetic authenticated request to the rehearsal stack. */
async function request(path, method = "GET", body, status = 200) {
  const res = await fetch(base + "/api/v1" + path, {
    method,
    headers: { Origin: base, Cookie: cookie, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
  if (res.headers.get("set-cookie")) cookie = res.headers.get("set-cookie").split(";")[0];
  assert.equal(res.status, status, method + " " + path);
  return status === 204 ? null : res.json();
}
/** Creates distinct versioned images using release metadata only, without changing application behavior. */
function prepareImages() {
  for (const service of ["api", "web"]) {
    docker(["tag", "folio-" + service + ":local", images[service + "Old"]]);
    tags.push(images[service + "Old"]);
    docker(
      ["build", "--pull=false", "-t", images[service + "New"], "-"],
      "FROM " +
        images[service + "Old"] +
        '\nLABEL org.opencontainers.image.version="2.0.0-rehearsal"\n',
    );
    tags.push(images[service + "New"]);
  }
}
/** Runs persistence and rollback using only the generated release project and its volume. */
async function run() {
  console.log("Isolated project:", project, "URL:", base);
  prepareImages();
  docker([...composeArgs, "up", "-d"]);
  await ready();
  const creds = { email: project + "@example.test", password: randomUUID() };
  await request("/auth/register", "POST", creds, 201);
  const note = await request(
    "/notes",
    "POST",
    { title: "Release persistence", body: "Synthetic rollback fixture" },
    201,
  );
  await request("/auth/logout", "POST", {}, 204);
  docker([...composeArgs, "down"]); // Deliberately keep the named volume.
  docker([...composeArgs, "up", "-d"]);
  await ready();
  await request("/auth/login", "POST", creds);
  assert.equal((await request("/notes/" + note.id)).body, note.body);
  console.log("PASS: data survives container recreation");
  env.API_IMAGE = images.apiNew;
  env.WEB_IMAGE = images.webNew;
  docker([...composeArgs, "up", "-d"]);
  await ready();
  assert.equal((await request("/notes/" + note.id)).body, note.body);
  console.log("PASS: versioned release update and data retained");
  env.API_IMAGE = images.apiOld;
  env.WEB_IMAGE = images.webOld;
  docker([...composeArgs, "up", "-d"]);
  await ready();
  assert.equal((await request("/notes/" + note.id)).body, note.body);
  await request("/notes/" + note.id + "?version=" + note.version, "DELETE", undefined, 204);
  await request("/auth/logout", "POST", {}, 204);
  console.log("PASS: rollback to previous image tags and data retained");
}
try {
  await run();
} finally {
  // Only the unique, disposable project generated above is removed; never the main Folio volume.
  try {
    docker([...composeArgs, "down", "-v"]);
  } catch (error) {
    console.error("Rehearsal cleanup:", error.message);
    process.exitCode = 1;
  }
  for (const tag of tags.reverse())
    try {
      docker(["image", "rm", tag]);
    } catch (error) {
      console.error("Temporary image cleanup:", error.message);
      process.exitCode = 1;
    }
}
