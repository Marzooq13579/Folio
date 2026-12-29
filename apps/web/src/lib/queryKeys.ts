import type { NoteListQuery, TaskListQuery } from "@folio/contracts";

export const queryKeys = {
  health: ["health", "live"] as const,
  me: ["auth", "me"] as const,
  dashboard: ["dashboard"] as const,
  notes: {
    all: ["notes"] as const,
    // Include all filters so different result pages never share a cache entry.
    list: (filters: NoteListQuery) => ["notes", "list", filters] as const,
    // Address a single entity independently of the list cache.
    detail: (id: string) => ["notes", "detail", id] as const,
  },
  tasks: {
    all: ["tasks"] as const,
    // Include all filters so different result pages never share a cache entry.
    list: (filters: TaskListQuery) => ["tasks", "list", filters] as const,
    // Address a single entity independently of the list cache.
    detail: (id: string) => ["tasks", "detail", id] as const,
  },
  categories: ["categories"] as const,
  tags: ["tags"] as const,
};
