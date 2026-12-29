import assert from "node:assert/strict";
import { accessSync, constants } from "node:fs";
import { GoogleGenAI } from "@google/genai";
import { loadConfig, modelConfigured } from "../apps/api/dist/config.js";
import { createModel } from "../apps/api/dist/modules/assistant/provider.js";
import { grounded, validateDraft } from "../apps/api/dist/modules/assistant/service.js";

const config = loadConfig();
if (process.env.ADC_FILE && !process.env.GOOGLE_APPLICATION_CREDENTIALS && !config.GEMINI_API_KEY) {
  process.env.GOOGLE_APPLICATION_CREDENTIALS = process.env.ADC_FILE;
}
assert.ok(modelConfigured(config), "Configure GOOGLE_CLOUD_PROJECT with ADC or GEMINI_API_KEY");
if (!config.GEMINI_API_KEY && process.env.GOOGLE_APPLICATION_CREDENTIALS) {
  accessSync(process.env.GOOGLE_APPLICATION_CREDENTIALS, constants.R_OK);
}
console.log(
  "Authentication:",
  config.GEMINI_API_KEY ? "Gemini API key" : "Vertex ADC",
  "Model:",
  config.GEMINI_MODEL,
  "Location:",
  config.GOOGLE_CLOUD_LOCATION || "global",
);
/** Reports the upstream error for synthetic test data only, without revealing credentials. */
function diagnosticTransport(options) {
  const client = new GoogleGenAI(options);
  return async (params) => {
    try {
      return await client.models.generateContent(params);
    } catch (error) {
      let detail = String(error?.message ?? "");
      try {
        const parsed = JSON.parse(detail);
        detail = parsed.error?.message ?? parsed.message ?? detail;
      } catch {
        /* non-JSON provider error */
      }
      if (config.GEMINI_API_KEY) detail = detail.split(config.GEMINI_API_KEY).join("[REDACTED]");
      detail = detail
        .replace(/(?:Bearer\s+|AIza|ya29\.)[\w.\-+/=]+/gi, "[REDACTED]")
        .replace(/https?:\/\/[^\s"'<>]+/gi, "[URL]")
        .replace(/[\w+/=.-]{80,}/g, "[REDACTED]")
        .slice(0, 650);
      console.error(
        "Upstream Gemini error:",
        JSON.stringify({ status: error?.status, message: detail }),
      );
      throw error;
    }
  };
}
const provider = createModel(config, diagnosticTransport);
const note = {
  id: "11111111-1111-4111-8111-111111111111",
  title: "Synthetic meeting",
  body: "Meet at Gate 3. Bring water.",
  categoryId: null,
  tagIds: [],
  version: 1,
  createdAt: "2026-12-29T00:00:00Z",
  updatedAt: "2026-12-29T00:00:00Z",
};
const notes = [{ note, ref: "N1", text: note.title + "\n" + note.body }];
const excerpts = notes.map((n) => ({ ref: n.ref, title: n.note.title, text: n.text }));
/** Runs each independent scenario once so one provider error does not hide the others. */
async function check(name, run) {
  try {
    await run();
    console.log("PASS:", name);
  } catch (error) {
    console.error("FAIL:", name, error.code ?? error.name, error.message);
    process.exitCode = 1;
  }
}
await check("live grounded note Q&A", async () => {
  const answer = grounded(await provider.answer("Where is the meeting?", excerpts), notes);
  assert.equal(answer.outcome, "answered");
  assert.match(answer.answer, /Gate 3/i);
});
await check("unsupported query abstention", async () => {
  const unsupported = grounded(
    await provider.answer("What is the registration fee?", excerpts),
    notes,
  );
  assert.equal(unsupported.outcome, "insufficient_evidence");
});
await check("grounded summary", async () => {
  const summary = grounded(
    await provider.answer(
      "Summarize the key themes and facts across these notes, with citations.",
      excerpts,
    ),
    notes,
  );
  assert.equal(summary.outcome, "answered");
  assert.ok(summary.sources.length);
});
await check("structured task draft", async () => {
  const draft = validateDraft(
    await provider.draftTask(
      "Create a high-priority task to send the report on 2030-01-15.",
      "2026-12-29",
    ),
  );
  assert.equal(draft.outcome, "answered");
  assert.match(draft.draft.title, /report/i);
  assert.equal(draft.draft.priority, "high");
  assert.equal(draft.draft.dueDate, "2030-01-15");
});
