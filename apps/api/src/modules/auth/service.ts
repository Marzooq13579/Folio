import argon2 from "argon2";
import { randomBytes } from "node:crypto";
import type { Pool } from "pg";
import type { Credentials } from "@folio/contracts";
import { transaction } from "../../db/transaction.js";
import { ApiError } from "../../middleware/errors.js";
import * as repo from "./repository.js";

/** Registers or authenticates and issues a fresh random opaque token. */
export async function authenticate(pool: Pool, input: Credentials, register: boolean) {
  const token = randomBytes(32).toString("hex");
  if (register) {
    const hash = await argon2.hash(input.password, { type: argon2.argon2id });
    const user = await transaction(pool, async (db) => {
      const user = await repo.insertAccount(db, input.email, hash);
      await repo.insertSession(db, user.id, token);
      return user;
    });
    return { user, token };
  }
  const account = await repo.findAccount(pool, input.email);
  // Execute an expensive hash for unknown accounts too.
  const valid = account
    ? await argon2.verify(account.password_hash, input.password)
    : (await argon2.hash(input.password), false);
  if (!account || !valid)
    throw new ApiError(401, "INVALID_CREDENTIALS", "Invalid email or password.");
  await repo.insertSession(pool, account.id, token);
  return { user: { id: account.id, email: account.email }, token };
}
