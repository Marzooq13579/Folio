import { healthSchema, type Health } from "@folio/contracts";

/** Reports process liveness without requiring a database or model provider. */
export function getLiveness(): Health {
  return healthSchema.parse({ status: "ok" });
}
