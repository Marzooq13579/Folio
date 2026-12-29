import { describe, it, expect } from "vitest";
import { terms, grounded, excerpt, validateDraft } from "./service.js";
import type { Note } from "@folio/contracts";
import { today } from "../../db/query.js";
const note: Note = {
  id: "11111111-1111-4111-8111-111111111111",
  title: "Sunrise run",
  body: "Meet at Gate 3.",
  categoryId: null,
  tagIds: [],
  version: 1,
  createdAt: "2026-12-29T00:00:00Z",
  updatedAt: "2026-12-29T00:00:00Z",
};
const data = [{ note, ref: "N1", text: excerpt(note, ["sunrise"]) }];
describe("grounding and calendar dates", () => {
  it("filters stop words and sanitizes tokens", () =>
    expect(terms("Where is the Sunrise run? & !")).toEqual(["sunrise", "run"]));
  it("accepts a server-mapped reference and exact quote", () =>
    expect(
      grounded({ claims: [{ claim: "Gate 3", ref: "N1", quote: "Meet at Gate 3." }] }, data)
        .sources[0]?.id,
    ).toBe(note.id));
  it("rejects fabricated references and quotes", () => {
    for (const [ref, quote] of [
      ["N9", "Meet at Gate 3."],
      ["N1", "Gate 9"],
    ])
      expect(grounded({ claims: [{ claim: "Wrong", ref, quote }] }, data).outcome).toBe(
        "insufficient_evidence",
      );
  });
  it("abstains on invalid or empty output", () => {
    expect(grounded({ claims: [] }, data).outcome).toBe("insufficient_evidence");
    expect(grounded(null, data).sources).toEqual([]);
  });
  it("uses calendar days at midnight in Kolkata", () =>
    expect(today("Asia/Kolkata", new Date("2026-12-28T20:00:00Z"))).toBe("2026-12-29"));
  it("validates task drafts without permitting injected fields or invalid dates", () => {
    const draft = {
      title: "Send report",
      description: "",
      status: "todo",
      priority: "high",
      dueDate: "2026-12-30",
    };
    expect(validateDraft({ draft }).draft).toEqual(draft);
    for (const bad of [
      null,
      { ...draft, userId: "foreign" },
      { ...draft, dueDate: "2026-02-30" },
      { ...draft, status: "done" },
    ])
      expect(validateDraft({ draft: bad }).outcome).toBe("insufficient_evidence");
  });
});
