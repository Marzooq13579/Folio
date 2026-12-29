import { config as dotenv } from "dotenv";
import { fileURLToPath } from "node:url";
import { loadConfig } from "../config.js";
import { createPool } from "./pool.js";
import { authenticate } from "../modules/auth/service.js";
import { createNote } from "../modules/notes/service.js";
import { create as createTask } from "../modules/tasks/repository.js";
import { findAccount } from "../modules/auth/repository.js";
/** Opt-in synthetic seed; does not reset an existing account. */
async function seed() {
  dotenv({ path: fileURLToPath(new URL("../../../../.env", import.meta.url)) });
  const email = process.env.DEMO_EMAIL,
    password = process.env.DEMO_PASSWORD;
  if (!email || !password || password.length < 10)
    throw Error("Set DEMO_EMAIL and DEMO_PASSWORD (10+ characters).");
  const pool = createPool(loadConfig());
  try {
    if (await findAccount(pool, email.toLowerCase())) {
      console.log("Demo account already exists");
      return;
    }
    const { user } = await authenticate(
      pool,
      { email: email.trim().toLowerCase(), password },
      true,
    );
    await createNote(pool, user.id, {
      title: "Sunrise run",
      body: "Meet at Gate 3. Bring water.",
      categoryId: null,
      tagIds: [],
    });
    await createTask(pool, user.id, {
      title: "Plan training",
      description: "Synthetic demo task",
      priority: "high",
      status: "todo",
      dueDate: "2000-01-01",
    });
    console.log("Synthetic demo created");
  } finally {
    await pool.end();
  }
}
seed().catch((e) => {
  console.error(e instanceof Error ? e.message : "Seed failed");
  process.exitCode = 1;
});
