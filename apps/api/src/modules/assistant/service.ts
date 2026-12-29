import { z } from "zod";
import type { AssistantQuery, AssistantResponse, Note } from "@folio/contracts";
import { noteListQuerySchema, taskDraftSchema, taskListQuerySchema } from "@folio/contracts";
import type { ModuleDependencies } from "../dependencies.js";
import { today } from "../../db/query.js";
import { listOwnedNotes, searchOwnedNotes } from "../notes/service.js";
import { listOwnedTasks } from "../tasks/service.js";
import { createModel } from "./provider.js";
const stop = new Set(
  "a an and are at be by can do does for from have how i in is it me my of on or should that the this to was what when where which who will with would you".split(
    " ",
  ),
);
const claims = z
  .object({
    claims: z
      .array(
        z
          .object({
            claim: z.string().trim().min(1).max(600),
            ref: z.string(),
            quote: z.string().min(1).max(300),
          })
          .strict(),
      )
      .max(8),
  })
  .strict();
const draftResult = z
  .object({ draft: taskDraftSchema.extend({ status: z.literal("todo") }).nullable() })
  .strict();
/** Extracts a small allowlisted lexeme set for partial-match FTS. */
export function terms(question: string) {
  return [
    ...new Set(
      (question.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter(
        (t) => t.length > 1 && !stop.has(t),
      ),
    ),
  ].slice(0, 8);
}
/** Selects a bounded excerpt near a matching word. */
export function excerpt(note: Note, words: string[]) {
  const body = note.body.toLowerCase(),
    positions = words.map((w) => body.indexOf(w)).filter((i) => i >= 0);
  const start = positions.length ? Math.max(0, Math.min(...positions) - 250) : 0;
  return (note.title + "\n" + note.body.slice(start, start + 1100)).slice(0, 1200);
}
/** Validates citations against the actual excerpts; does not claim to prove entailment. */
export function grounded(
  raw: unknown,
  notes: { note: Note; ref: string; text: string }[],
): AssistantResponse {
  const fallback: AssistantResponse = {
    outcome: "insufficient_evidence",
    answer: "I couldn't find enough evidence in your notes to answer that.",
    sources: [],
  };
  const parsed = claims.safeParse(raw);
  if (!parsed.success || !parsed.data.claims.length) return fallback;
  const sources: AssistantResponse["sources"] = [],
    lines: string[] = [];
  for (const c of parsed.data.claims) {
    const hit = notes.find((n) => n.ref === c.ref);
    if (!hit || !c.quote.trim() || !hit.text.includes(c.quote)) return fallback;
    lines.push(c.claim + " [" + c.ref + "]");
    sources.push({
      ref: c.ref,
      kind: "note",
      id: hit.note.id,
      title: hit.note.title,
      quote: c.quote,
    });
  }
  return { outcome: "answered", answer: lines.join("\n"), sources };
}
/** Validates a proposed task without executing any writes. */
export function validateDraft(raw: unknown): AssistantResponse {
  const parsed = draftResult.safeParse(raw);
  if (!parsed.success || !parsed.data.draft)
    return {
      outcome: "insufficient_evidence",
      answer: "I couldn't prepare a valid task. Please describe one specific action.",
      sources: [],
    };
  return {
    outcome: "answered",
    answer: "Review this task before creating it.",
    sources: [],
    draft: parsed.data.draft,
  };
}
/** Summarizes bounded content from the owned collection and discloses partial coverage. */
async function summarize(deps: ModuleDependencies, user: string): Promise<AssistantResponse> {
  const result = await listOwnedNotes(
    deps.pool!,
    user,
    noteListQuerySchema.parse({ pageSize: 12 }),
  );
  if (!result.total)
    return {
      outcome: "insufficient_evidence",
      answer: "You have no notes to summarize.",
      sources: [],
      total: 0,
    };
  const notes = result.items.map((note, i) => ({
    note,
    ref: "N" + (i + 1),
    text: (note.title + "\n" + note.body).slice(0, 4000),
  }));
  const provider = deps.model ?? createModel(deps.config);
  const response = grounded(
    await provider.answer(
      "Summarize the key themes and facts across these notes, with citations.",
      notes.map((n) => ({ ref: n.ref, title: n.note.title, text: n.text })),
    ),
    notes,
  );
  const partial =
    result.total > notes.length ||
    notes.some((n) => n.text.length < n.note.title.length + 1 + n.note.body.length);
  return {
    ...response,
    total: result.total,
    answer: `Reviewed ${notes.length} of ${result.total} notes${partial ? " (bounded excerpts; coverage is partial)" : ""}.\n${response.answer}`,
  };
}
/** Dispatches explicit task lookups, summaries, drafts or scoped note Q&A. */
export async function ask(
  deps: ModuleDependencies,
  user: string,
  input: AssistantQuery,
): Promise<AssistantResponse> {
  const pool = deps.pool!;
  if (input.mode === "summary") return summarize(deps, user);
  if (input.mode === "draftTask") {
    const provider = deps.model ?? createModel(deps.config);
    return validateDraft(
      await provider.draftTask?.(input.question, today(deps.config.APP_TIME_ZONE)),
    );
  }
  if (input.mode === "pending" || input.mode === "overdue") {
    const result = await listOwnedTasks(
      pool,
      user,
      taskListQuerySchema.parse({ due: input.mode, pageSize: 5, sort: "dueDate", order: "asc" }),
      today(deps.config.APP_TIME_ZONE),
    );
    return {
      outcome: "answered",
      answer: result.total
        ? "You have " + result.total + " " + input.mode + " task(s). Showing up to five."
        : "You have no " + input.mode + " tasks.",
      total: result.total,
      sources: result.items.map((t, i) => ({
        ref: "T" + (i + 1),
        kind: "task",
        id: t.id,
        title: t.title,
        quote: t.dueDate ? "Due " + t.dueDate : "No due date",
      })),
    };
  }
  const words = terms(input.question),
    notes = (await searchOwnedNotes(pool, user, words)).map((note, i) => ({
      note,
      ref: "N" + (i + 1),
      text: excerpt(note, words),
    }));
  if (!notes.length) return grounded(null, []);
  const provider = deps.model ?? createModel(deps.config);
  return grounded(
    await provider.answer(
      input.question,
      notes.map((n) => ({ ref: n.ref, title: n.note.title, text: n.text })),
    ),
    notes,
  );
}
