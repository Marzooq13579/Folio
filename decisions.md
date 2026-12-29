# Architectural decisions

| Decision                                             | Rationale / trade-off                                                                                                                                |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Modular Express monolith + React/Vite npm workspaces | One deployable API is enough; explicit routes/controllers/services/repositories keep code understandable without microservice overhead.              |
| PostgreSQL + numbered SQL migrations                 | Enforce ownership, constraints, indexing and transactions at the database; SQL is explicit.                                                          |
| Shared Zod DTOs                                      | Runtime validation and TypeScript consistency, with build order dependency.                                                                          |
| Opaque hashed sessions, Argon2id, same-origin proxy  | Revocable sessions, no browser-stored bearer token. DB lookup per request. Origin guard prevents cross-origin writes.                                |
| Version-guarded transactions                         | Detect lost writes. Row locks serialize updates; client retains edits on conflict. Taxonomy locks precede note locks.                                |
| Owner-scoped composite foreign keys                  | A malicious client cannot connect a note to another account's tag/category. Repository queries always require owner.                                 |
| PostgreSQL FTS + offset pagination                   | No extra search infrastructure, parameterized queries, stable tie-breaking; deep pages/concurrent inserts can shift result pages.                    |
| DATE for due dates, UTC timestamps                   | Due date is a day rather than an instant; configured timezone controls overdue and today.                                                            |
| Lexical retrieval + structured LLM citations         | Bounded, inspectable context; synonyms and entailment remain limitations.                                                                            |
| Explicit task actions                                | Deterministic read-only assistant tools rather than arbitrary model execution.                                                                       |
| TanStack Query and native controls                   | Cache invalidation, cancellation and accessible forms; simple status movement rather than drag-and-drop.                                             |
| Native modal dialogs and responsive columns          | Accessible focus containment without a larger UI library; compact paginated status columns rather than infinite scrolling.                           |
| Compose + immutable image tags                       | Repeatable startup and rollback without cloud credentials. TLS belongs at ingress.                                                                   |
| Test isolation                                       | Uses a dedicated PostgreSQL \*\_test DB and synthetic accounts; only test users are deleted. Model double is injected exclusively in tests.          |
| Scope restraint                                      | Assignment describes AI capabilities as examples; implement note Q&A and task actions rather than embedding/search pipelines or model-driven writes. |

## Gemini provider migration (29 December 2026)

- Reuse the NuPlay pattern: @google/genai 2.10.0, injectable transport, one lazy SDK client per app, JSON schema, bounded output, 30-second timeout and one attempt.
- Default to gemini-3.5-flash; GEMINI_MODEL allows switching to gemini-3.8-flash without a code change. Flash is sufficient for the bounded retrieval task; no additional OpenAI fallback or Vertex setup is needed for this assignment.
- Keep Folio's existing Zod and exact-citation validation. The NuPlay implementation used Zod 4 generated JSON Schema; Folio uses Zod 3, so the provider declares a small equivalent output schema and validates it separately.
- Do not copy credentials from NuPlay. The user supplies GEMINI_API_KEY in the untracked .env.

## Optional AI extension

- Collection summary: reuse the existing owner-scoped notes list and exact-quote grounding. A single call reviews at most 12 recent notes, 4,000 characters each; disclose partial coverage rather than silently implying a complete summary of arbitrarily large collections.
- Natural-language task creation: generate a single strictly validated draft using the configured calendar date. Model never writes; explicit UI confirmation calls the existing authenticated task-create endpoint. No separate write tool, schema migration, or permission policy needed.
- Defer embeddings: a reliable implementation needs embedding model selection, vector storage, synchronization on edits/deletes, backfill, privacy/cost controls and retrieval evaluation. Existing FTS remains the intentional lean design.

## Vertex AI ADC authentication (29 December 2026)

- NuPlay's provider supports an explicit Gemini Developer API key first and Vertex AI ADC otherwise. Corrected Folio to support both, using the same project/location fallback and rejecting ambiguous ambient Google API keys.
- Local Compose ADC override uses a read-only bind mount into the API only; the credential remains on the host, outside the build context. Default Compose and CI remain keyless-compatible. Managed production ADC uses the runtime identity.
- Health readiness reports authentication configuration, not a successful provider call. No credential contents copied or exposed.

### Provider decision — 29 December 2026

Owner opted not to use OpenAI because API billing is separate. Stopped the partial integration before any OpenAI request, removed the partial adapter and container key injection, restored Gemini selection. Existing local unused key remains untracked and is not consumed by application code. Owner may revoke it. Vertex ADC billing remains disabled; Google AI Studio free-tier Developer API is an alternative supported by the existing adapter, subject to account/model quotas.

- Local testing uses a Google AI Studio free-tier Developer API key and gemini-3.5-flash-lite after a 503 from gemini-3.5-flash. Keep paid billing disabled for this project; no model fallback or automatic paid-tier upgrade.
- Final verified local AI configuration uses Gemini Developer API key and gemini-3.5-flash-lite. The optional Vertex ADC path remains available but is not needed for the regular Compose deployment. All four local real-model tests passed; no retry or alternate model fallback was added.
- Standard Compose build and live acceptance passed with the Developer API key; no ADC file mount required. Keep the bounded single-attempt model behavior and distinguish temporary upstream availability from implementation defects.
- Preserve the 10–128 character password policy and render shared Zod validation failures as user-facing messages, with an inline registration requirement before submission. Verified focused browser behavior without calling the backend for invalid input.

## Submission quality pass

- Keep ESLint 9 and add pinned Prettier 3.5.3 as a development-only dependency. Separate lint and formatting scripts avoid mixing correctness with style and make results reproducible in CI. Preserve the npm-generated lockfile and the original architecture document.
- Retain `openapi.ts`: it generates required API documentation from Zod contracts and is unrelated to OpenAI. Gemini remains the sole AI provider.
- Keep the final scope lean: no embeddings, external model tools, or automatic writes. Local Compose release rehearsal demonstrates versioned promotion and rollback without requiring a paid cloud deployment; remote CI/release status must be reported separately.
