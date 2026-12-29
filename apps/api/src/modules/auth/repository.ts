import type { Pool, PoolClient } from "pg";
import { createHash } from "node:crypto";
type DB = Pool | PoolClient;
type Account = { id: string; email: string; password_hash: string };

/** Stores only the SHA-256 digest of a random session token. */
export function digest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}
/** Retrieves credentials by normalized email. */
export async function findAccount(db: DB, email: string) {
  return (
    await db.query<Account>("SELECT id,email,password_hash FROM users WHERE email=$1", [email])
  ).rows[0];
}
/** Creates an account without returning its password hash to callers. */
export async function insertAccount(db: DB, email: string, hash: string) {
  return (
    await db.query<{ id: string; email: string }>(
      "INSERT INTO users(email,password_hash) VALUES($1,$2) RETURNING id,email",
      [email, hash],
    )
  ).rows[0]!;
}
/** Persists a seven-day revocable session. */
export async function insertSession(db: DB, id: string, token: string) {
  await db.query(
    "INSERT INTO sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '7 days')",
    [digest(token), id],
  );
}
/** Resolves a valid unexpired session. */
export async function findSession(db: DB, token: unknown) {
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) return undefined;
  return (
    await db.query<{ id: string; email: string }>(
      "SELECT u.id,u.email FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.token_hash=$1 AND s.expires_at>now()",
      [digest(token)],
    )
  ).rows[0];
}
/** Revokes only the supplied token. */
export async function revokeSession(db: DB, token: unknown) {
  if (typeof token === "string")
    await db.query("DELETE FROM sessions WHERE token_hash=$1", [digest(token)]);
}
