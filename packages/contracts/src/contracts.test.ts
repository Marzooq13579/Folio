import { describe, expect, it } from "vitest";
import {
  assistantQuerySchema,
  credentialsSchema,
  noteCreateSchema,
  notePatchSchema,
  taskCreateSchema,
  taskListQuerySchema,
} from "./index.js";

describe("shared API contracts", () => {
  it("normalizes email without trimming passwords", () => {
    expect(credentialsSchema.parse({ email: " A@Example.com ", password: " secret123 " })).toEqual({
      email: "a@example.com",
      password: " secret123 ",
    });
  });
  it("defaults note fields and rejects client-provided ownership", () => {
    expect(noteCreateSchema.parse({ title: " Race " })).toEqual({
      title: "Race",
      body: "",
      categoryId: null,
      tagIds: [],
    });
    expect(noteCreateSchema.safeParse({ title: "Race", userId: "foreign" }).success).toBe(false);
  });
  it("requires a meaningful versioned patch and retains explicit null", () => {
    expect(notePatchSchema.safeParse({ version: 1 }).success).toBe(false);
    expect(notePatchSchema.parse({ version: 1, categoryId: null })).toEqual({
      version: 1,
      categoryId: null,
    });
  });
  it("rejects impossible dates and invalid list controls", () => {
    expect(taskCreateSchema.safeParse({ title: "Run", dueDate: "2025-02-30" }).success).toBe(false);
    expect(taskListQuerySchema.safeParse({ sort: "userId" }).success).toBe(false);
    expect(taskListQuerySchema.parse({ page: "2" }).page).toBe(2);
  });
  it("requires questions only for note Q&A", () => {
    expect(assistantQuerySchema.safeParse({ mode: "ask" }).success).toBe(false);
    expect(assistantQuerySchema.parse({ mode: "pending" })).toEqual({ mode: "pending" });
  });
});
