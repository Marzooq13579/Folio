import type { Pool, PoolClient } from "pg";
import { ApiError } from "../middleware/errors.js";
export type DB = Pool | PoolClient;

/** Creates parameterized conditions; only server-owned SQL fragments are interpolated. */
export class Conditions {
  values: unknown[];
  clauses: string[];
  constructor(owner: string, alias = "") {
    this.values = [owner];
    this.clauses = [alias + "user_id=$1"];
  }
  /** Binds a parameter and returns its SQL placeholder. */
  bind(value: unknown) {
    this.values.push(value);
    return "$" + this.values.length;
  }
  /** Appends an explicitly constructed predicate. */
  add(sql: string) {
    this.clauses.push(sql);
  }
  /** Joins predicates into an AND expression. */
  get where() {
    return this.clauses.join(" AND ");
  }
}
/** Maps database timestamps to the shared JSON format. */
export function dates<T extends { createdAt: Date; updatedAt: Date }>(row: T) {
  return { ...row, createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString() };
}
/** Reports a missing owned entity without leaking whether it belongs to another user. */
export function required<T>(value: T | undefined): T {
  if (!value) throw new ApiError(404, "NOT_FOUND", "Item not found.");
  return value;
}
/** Computes a calendar date in the workspace's configured time zone. */
export function today(zone: string, now = new Date()) {
  const p = new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  return ["year", "month", "day"].map((t) => p.find((x) => x.type === t)!.value).join("-");
}
