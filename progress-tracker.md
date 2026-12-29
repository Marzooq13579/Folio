# Folio progress tracker

Updated 29 December 2026.

**Implementation:** P0-P5 complete. Owner verified the full manual UI checklist, live Docker acceptance with Gemini, and local release rehearsal. The complete GitHub Actions CI run has passed; cloud deployment and remote registry publication remain separate.

## Final submission status

| Check                                          | Result                                                                                                                                                                                                                                                     |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Manual UI acceptance (owner report)            | Passed: auth, notes, taxonomy, search/filter/sort/page, tasks/board/list, dashboard, all five assistant actions, source citations, cross-account isolation, responsive UI and persistence.                                                                 |
| Live Gemini local and Docker (owner report)    | Passed: four model scenarios, plus core deployed API and deterministic task actions.                                                                                                                                                                       |
| Docker release rehearsal (owner report)        | Passed: recreation, versioned update, rollback and retention.                                                                                                                                                                                              |
| Post-format automated checks (agent execution) | Prettier, ESLint, strict TypeScript, production build, 21/21 unit tests, fresh PostgreSQL migration with no-op replay, 7/7 PostgreSQL integration tests, 1/1 Playwright journey using installed Chrome, and both Compose configuration validations passed. |
| Submission review                              | PDF requirements mapped in `docs/submission.md`; architecture and ER diagrams, OpenAPI, deployment/rollback and AI disclosure present.                                                                                                                     |
| Credentials and cleanup                        | Actual local secret values and common key signatures searched in repository source; no matches. Removed unused synthetic fixture, superseded P0 review and redundant original archive; preserved `.env`, original architecture and database data.          |
| Optional embedding retrieval                   | Not implemented; lexical full-text search and bounded collection summary implemented.                                                                                                                                                                      |
| GitHub and cloud                               | Repository published on GitHub; full [CI run #4](https://github.com/Marzooq13579/Folio/actions/runs/52568499158) passed. Demo recording provided separately; no cloud-hosted URL or remote image publication claimed.                                      |

The following sections preserve the chronological implementation and testing history; earlier pending results are superseded by the final status and later entries.

| Phase                       | Status             | Evidence                                                                                                                                                                                                                    |
| --------------------------- | ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P0 Foundation               | Complete           | Archive restored, 62 original files verified; owner installed dependencies; initial 9 tests passed. Original ARCHITECTURE.md preserved.                                                                                     |
| P1 Core                     | Complete (native)  | PostgreSQL migration, sessions, protected shell and runtime; clean DB migration applied twice with second run a no-op. Docker config added; daemon unavailable.                                                             |
| P2 Knowledge + tasks        | Complete           | Notes, taxonomy, board/list, search, sorting, pagination, versioned edits; API and browser tests passed.                                                                                                                    |
| P3 Dashboard + AI + release | Implemented        | Dashboard, deterministic task actions and grounding with model double passed. Gemini 3.5 Flash adapter implemented; live request not executed (no configured key). CI and release workflows present; not remotely executed. |
| P4 Verification             | Native checks pass | 17 unit + 6 real-PostgreSQL integration + 1 browser journey, smoke and persistence passed. Compose config validated; actual builds/startup/rollback blocked by Docker named-pipe permissions.                               |
| P5 Documentation            | Complete           | README, decision log, architecture/ER diagrams, generated OpenAPI, deployment/rollback and AI evaluation. Cloud deployment and repository publication not performed.                                                        |

## Executed verification

| Check                                                      | Result                                                                                                                                                          |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Strict TypeScript, ESLint, production build                | Pass across workspaces                                                                                                                                          |
| Unit                                                       | 17/17 pass                                                                                                                                                      |
| Argon2 native hashing/verify                               | Pass                                                                                                                                                            |
| PostgreSQL 16.1 on isolated \*\_test DB                    | Pass; final schema applied once, second run no-op                                                                                                               |
| Integration                                                | 6/6 pass: origin/auth/expiry/logout, isolation/atomic taxonomy, task race and due-date logic, dashboard, grounding, missing model key                           |
| Smoke through Vite proxy                                   | Pass: readiness, register, create, retrieve, delete, logout                                                                                                     |
| Playwright + installed Chrome                              | 1/1 full journey pass: register, note create/reload, label creation, note edit/reload, task create/move/edit, dashboard, overdue assistant, logout              |
| Responsive                                                 | Assistant checked for horizontal overflow at 1440, 768, 360 px; inspected desktop overview/notes/board and mobile assistant screenshots in ignored test-results |
| Persistence                                                | Synthetic note remained after stopping and restarting native PostgreSQL                                                                                         |
| EXPLAIN (ANALYZE, BUFFERS)                                 | Executed for owned note FTS and overdue tasks; see docs/query-plans.md                                                                                          |
| Compose configuration                                      | Pass for both development and release configurations                                                                                                            |
| Compose up --build                                         | Attempted; blocked: Docker engine named pipe unavailable                                                                                                        |
| Container image builds, persistence and rollback rehearsal | Not executed; Docker daemon unavailable                                                                                                                         |
| Live model call                                            | Not executed; key not configured                                                                                                                                |
| GitHub CI/release, cloud deployment                        | Not executed or published; configuration supplied                                                                                                               |

## Defects fixed during verification

- npm workspace permissions initially blocked installation; owner installed successfully.
- node-postgres CommonJS cannot provide the named Pool export at runtime; changed to the default import.
- Local PostgreSQL initially could not be reached across command sessions. Running the isolated DB and tests in one process scope succeeded.
- Browser verification exposed incorrect exact accessible names on the category and note fields. Explicit labels fixed both; scoped the task priority assertion to the card to avoid ambiguous option matches.
- Simplified the tag table's initial definition before release to avoid duplicate indexes; verified final migration against a fresh test database.

## Remaining external checks

1. Start Docker Desktop and run the documented Compose build, persistence and versioned rollback rehearsal.
2. Configure a model key via untracked .env, then exercise synthetic note Q&A and abstention.
3. Initialize/push a Git repository if desired, run the CI workflow, publish tagged images and optionally deploy. Git metadata is not writable in the connected workspace; no repository or cloud resource was created.

At initial completion, optional summaries, embeddings/semantic similarity and natural-language task creation were deferred. See the extension update below for the current scope.

### Docker retry — 29 December 2026

Owner confirmed Docker Desktop is running. Attempted Docker info against both configured contexts (default and desktop-linux); both named pipes returned Access is denied in the connected session. Compose runtime verification remains blocked by Docker API permissions, not the stopped daemon. Owner can run Compose from the normal local PowerShell terminal.

### Gemini migration - verified 29 December 2026

- Replaced OpenAI with @google/genai 2.10.0 and gemini-3.5-flash, following NuPlay's injectable SDK transport, structured output and bounded request policy.
- Regression: typecheck, lint, build, 17/17 unit, 6/6 real-PostgreSQL integration, smoke, 1/1 browser journey all passed. Both Compose configs validated. Gemini credentials are injected into the API container only.
- Corrected transient NuPlay-specific file:vendor/native-domexception lock reference to registry node-domexception@1.0.0 with integrity. Recursively scanned entire lock (no local file dependencies). Clean manifest-only npm ci --dry-run --offline succeeded, planning 474 packages. User's Docker build was initiated before the correction; rerun required.
- Live Gemini request not executed (no configured key); Docker runtime remains blocked from this connected session due to named-pipe permissions.

### Optional AI features and Docker status — 29 December 2026

- Implemented bounded, citation-validated collection summary and natural-language task draft with explicit confirmation via the existing task endpoint. No schema migration or new dependency.
- Semantic embeddings remain deferred to avoid an indexing/backfill/maintenance pipeline. Summary limits: 12 recent notes, 4,000 characters per note; partial coverage shown.
- Verified strict TypeScript, ESLint, production build, 18/18 unit tests, 7/7 integration tests on a newly initialized real PostgreSQL 16 database, and 1/1 Playwright browser journey. New integration covers owned summary, draft/no implicit write, confirmed creation, cross-account protection and unavailable model. Both Compose configurations validate (production uses placeholder image tags for configuration only).
- Owner supplied docker ps -a showing web, API and PostgreSQL healthy and migration exited 0: initial Compose startup now confirmed by owner. This is before the new source changes were rebuilt. Direct Docker API access from connected session denied, and HTTP requests to localhost:8080 timed out. No container modification or other project disruption attempted.
- Added npm run test:live -- --require-ai for deployed acceptance. Attempted against localhost:8080, blocked before readiness by ETIMEDOUT. GEMINI_API_KEY is empty in local .env; live provider verification remains outstanding. No actual live Gemini response, new-image deployment or rollback rehearsal claimed.
- Next: owner configures Gemini key, rebuilds Compose, and executes the live acceptance and browser suite as documented in README.md.
- Browser regression detail: Playwright reported the workspace test case passed (9.1s), but the development-server teardown did not return; the command session was interrupted afterward. The newly added summary/draft AI API flows passed integration tests using the injected model double, not real Gemini.

### Vertex AI ADC correction — 29 December 2026

- Compared the actual NuPlay provider: nonblank GEMINI_API_KEY uses Developer API, otherwise GOOGLE_CLOUD_PROJECT and GOOGLE_CLOUD_LOCATION select Vertex AI with ADC. Implemented matching behavior; retained the existing configurable Folio model.
- Verified local standard ADC file exists and gcloud exposes an active project; populated untracked .env with the active project, global location and host ADC file path (not credential contents). No credential copied or embedded.
- Added optional compose.adc.yaml read-only credential mount for API only; regular Compose and production config remain valid.
- Passed typecheck, lint, production build, 20/20 unit tests (including ADC fallback, location and ambiguous-key guard), and development ADC/production Compose config validation.
- A live synthetic request through the Folio provider returned MODEL_UNAVAILABLE; a sanitized SDK diagnostic returned ENOTFOUND. This connected environment cannot resolve the required endpoint; no successful Vertex call claimed. Live Docker test still requires execution in the owner's normal PowerShell using the ADC override.

### Live Compose report from owner

Owner supplied successful build and startup of the ADC-enabled images. Live test passed readiness, OpenAPI, auth, taxonomy, notes, search, ownership, optimistic concurrency, tasks, dashboard and deterministic assistant. First real Gemini query returned HTTP 503 MODEL_UNAVAILABLE. Provider authentication/model generation is still unverified; local isolated provider testing is the next step before rebuilding Docker.

- Local provider acceptance script added; 21/21 unit tests, lint, and API/contracts build passed. Direct local provider test from connected session confirmed Vertex ADC configuration, then failed with sanitized ENOTFOUND before a successful response. The user should run npm run test:ai in their normal host PowerShell to distinguish environment DNS restriction from actual cloud permissions.

### Diagnostic split for local AI verification

- Owner ran test:ai on native Windows; authentication configuration was recognized but the provider returned generic MODEL_UNAVAILABLE without a recognized diagnostic category. Docker is not required to reproduce the problem.
- Added `npm run diagnose:ai` to verify ADC token issuance, plain generation and structured generation separately with synthetic inputs. It prints only a redacted short diagnostic, never a token or raw request object. Connected run failed during ADC token issuance with DNS ENOTFOUND for oauth2.googleapis.com; owner must run the diagnostic in normal PowerShell for the actual host error.
- Owner's native diagnostic passed ADC token issuance, then SDK basic generation returned Forbidden (403). Found SDK 2.10.0's retry wrapper discards non-retryable response bodies; removed explicit retryOptions (still one fetch) and added direct authenticated Vertex REST diagnostic. No cloud configuration or IAM changes made. Await exact Google error reason before changing access or model.
- OpenAI switch cancelled before any paid API call at owner request. Partial integration reverted; Gemini remains the only implemented provider. Local OpenAI key is unused and not injected by Compose. Consider an eligible Google AI Studio free-tier key with synthetic data instead of Vertex ADC billing.
- Owner configured a Gemini Developer API key; live test with gemini-3.5-flash returned upstream HTTP 503. Switched only untracked .env to gemini-3.5-flash-lite (documented free-tier model). No live charges or additional provider calls initiated; await owner rerun.
- User's host reported HTTP 503 for both Developer API flash and flash-lite. Updated standalone diagnose:ai with key-header model metadata lookup and minimal direct Developer API REST generation. No paid tier enablement, no auto-retry or further model substitutions; need underlying provider response before deciding next action.
- Owner reran Developer API diagnostic on native Windows with gemini-3.5-flash-lite: model lookup confirmed generateContent support, direct REST generation passed, SDK basic generation passed, and structured JSON generation passed. Free-tier provider connectivity recovered; full four-scenario application AI acceptance still pending.
- New Google AI Studio project diagnostics passed. Native application AI test passed grounded Q&A, but subsequent unsupported-query request returned HTTP 503. Owner supplied peak usage at 3/15 RPM, 216/250K TPM and 5/500 RPD; no apparent quota exhaustion. Added test-only sanitized upstream error reporting and independent single-attempt scenario execution to isolate failures. Production provider remains unchanged (no retries or model changes).

### Verified live local Gemini acceptance

Owner ran the native Windows `npm run test:ai` with the new Google AI Studio Developer API key and gemini-3.5-flash-lite. All four scenarios passed: grounded note Q&A, unsupported query abstention, grounded summary and structured task draft. No retries or provider code changes were needed. Earlier 503s were intermittent; exact service-side cause was not independently confirmed. Next: rebuild regular Compose (no ADC mount) and rerun live acceptance plus browser tests against Docker.

- Owner rebuilt regular Compose with Developer API key: all four services reached expected state (database/API/web healthy, migration exited 0). Deployed acceptance passed all core checks and grounded note Q&A/citation assertions, then unsupported-question request failed with 503 MODEL_UNAVAILABLE at script line 55. Updated live test to report each independent AI scenario, retain failure exit status, clean synthetic records and continue after one provider failure. No app rebuild needed for test-only change. Docker full AI acceptance not yet marked passed.

### Verified live Docker acceptance

Owner ran `npm run test:live -- --require-ai` successfully against the rebuilt standard Compose stack. All core checks passed: readiness, OpenAPI, auth, taxonomy, notes, search, ownership, optimistic concurrency, tasks, dashboard, deterministic assistant. All real Gemini checks passed: grounded Q&A/citations, abstention, summary, confirmed task creation. No ADC mount or OpenAI key required. Earlier upstream 503 was intermittent. Remaining: browser test against Docker, persistence/rollback rehearsal, repository/CI submission.

### Browser and release rehearsal

Owner supplied Playwright result: workspace journey 1/1 passed in 3.2s (4.3s total). Confirm PLAYWRIGHT_BASE_URL=http://localhost:8080 and PLAYWRIGHT_EXTERNAL_SERVER=1 were set in that terminal to establish it used Docker. Added isolated npm run test:release for persistence, versioned update and rollback; syntax checked, runtime verification awaits owner execution. It does not stop or delete the main Folio stack and does not make AI calls.

### Release rehearsal and manual usability fix

- Owner ran npm run test:release successfully: data survived container recreation, metadata-distinct versioned release update passed, rollback to prior image tags preserved data. Unique rehearsal containers, network, volume and temporary image tags cleaned up. Windows stdin console-mode warnings were non-fatal; this is deployment-mechanism evidence rather than a historical schema-compatibility test.
- Manual registration revealed raw Zod issue JSON for short passwords. Added clear shared credential validation messages, a visible registration password-length hint, a shared Zod-aware ErrorPanel, and clearing stale validation errors on edits. No authentication policy or database change.
- Typecheck, lint, 21/21 unit tests and production build passed. Focused Chromium browser check on compiled frontend passed: visible hint, friendly 10-character error, error clears on edit, invalid credentials send no API request. Extended full E2E test to cover this regression; rerun against rebuilt Docker for final verification.

## Reviewer README and remote CI follow-up

- Expanded README into a reviewer-facing HLD, architecture and detailed ER diagram, backend and AI flows, data consistency/security, API reference, setup, tests, deployment and release/rollback, design trade-offs and deliverable links.
- First GitHub Actions run passed dependency install, typecheck, lint, format, production build, 21 unit tests, two migration executions and 7 integration tests. Browser installation failed because `ubuntu-latest` selected Ubuntu 26.04, unsupported by pinned Playwright 1.51. The installed Playwright host-platform code identifies Ubuntu 24.04 as supported. Pinned CI/release runner to `ubuntu-24.04`; rerun required to establish remote E2E and Docker smoke results. Local Playwright and Docker acceptance results are unchanged.
