# Folio — AI-powered knowledge workspace

Folio is a personal knowledge and task management platform built for the Fitpage Full Stack AI Engineer take-home assignment. Users organize notes, track priorities and deadlines, and ask a grounded AI assistant questions about their own workspace.

- [Start the application](#quick-start)
- [High-level design](#high-level-design-hld)
- [Database design](#database-design)
- [AI architecture](#ai-architecture)
- [API reference](#api-reference)
- [Testing](#testing)
- [Deployment and CI/CD](#deployment-and-cicd)
- [Decisions and trade-offs](#decisions-and-trade-offs)

## Features

| Area      | Capabilities                                                                                                                                    |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Accounts  | Registration, login, logout, revocable sessions and user-level isolation                                                                        |
| Notes     | Create, edit, delete, categories, multiple tags, full-text search, filters, sorting and pagination                                              |
| Tasks     | CRUD, priority, due dates, status, Kanban board and list view                                                                                   |
| Dashboard | Note count, pending/overdue/due-today counts, recent notes and upcoming deadlines                                                               |
| Assistant | Grounded note Q&A with citations, bounded collection summaries, pending/overdue lookups, natural-language task draft with explicit confirmation |
| UI        | Responsive layouts, accessible forms, loading, empty and error states                                                                           |

## Quick start

**Prerequisites:** Docker Desktop (or Docker Engine with Compose v2) and Git. Node.js 22+ is only required for host development and test scripts.

```powershell
git clone https://github.com/Marzooq13579/Folio.git
cd Folio
Copy-Item .env.example .env
# Optional: configure GEMINI_API_KEY in .env to enable AI generation.
docker compose up --build -d
docker compose ps -a
```

On Linux/macOS, replace `Copy-Item .env.example .env` with `cp .env.example .env`. If you already have an `.env`, do not overwrite it. The example uses local-only database credentials; choose a strong URL-safe password for non-local environments.

| Endpoint                                                                         | Purpose                                         |
| -------------------------------------------------------------------------------- | ----------------------------------------------- |
| [http://localhost:8080](http://localhost:8080)                                   | Register and use the workspace                  |
| [http://localhost:8080/api/docs](http://localhost:8080/api/docs)                 | Interactive Swagger API documentation           |
| [http://localhost:8080/api/openapi.json](http://localhost:8080/api/openapi.json) | OpenAPI 3 specification                         |
| [http://localhost:8080/health/live](http://localhost:8080/health/live)           | Liveness                                        |
| [http://localhost:8080/health/ready](http://localhost:8080/health/ready)         | Database readiness and model configuration flag |

Expected services: `db`, `api` and `web` healthy; `migrate` exits successfully (code 0). Only the web port is exposed. `docker compose down` stops the stack without deleting its database volume; avoid `down -v` unless intentionally deleting all data.

### AI configuration

In the untracked `.env`, set `GEMINI_API_KEY` to your own Gemini Developer API key. The example selects `GEMINI_MODEL=gemini-3.5-flash-lite`, which was verified during live acceptance. No API key is required for regular notes/tasks or deterministic task lookups. The provider is an optional runtime dependency; temporary provider failures return a recoverable error without making the rest of the application unavailable. Model and quotas depend on the selected Google project.

For Vertex AI instead, leave `GEMINI_API_KEY` blank, set `GOOGLE_CLOUD_PROJECT`, `GOOGLE_CLOUD_LOCATION` (default `global`) and a model available in the project, unset ambient `GOOGLE_API_KEY`, and use Application Default Credentials (ADC). If credentials are missing, sign in with `gcloud auth application-default login`. Windows local Docker example:

```powershell
$env:ADC_FILE = Join-Path $env:APPDATA "gcloud/application_default_credentials.json"
docker compose -f compose.yaml -f compose.adc.yaml up --build -d
```

The ADC mount is read-only and API-only; never copy the JSON or key into Git. In cloud production, use an attached service identity where possible. `modelConfigured` reports configuration, not a successful model request.

## High-level design (HLD)

### Technology stack

| Layer          | Technology                                                      | Why                                                                  |
| -------------- | --------------------------------------------------------------- | -------------------------------------------------------------------- |
| Frontend       | React, TypeScript, Vite, React Router, TanStack Query           | Feature-based UI, typed state and API caching/invalidation           |
| Backend        | Node.js, Express 4, TypeScript, Zod                             | Lean modular monolith and shared runtime validation                  |
| Database       | PostgreSQL 16, node-postgres, SQL migrations                    | Transactions, constraints, relational model, native full-text search |
| AI             | Google GenAI SDK (Gemini)                                       | Structured outputs, bounded retrieval and swappable provider seam    |
| Infrastructure | Docker, Compose, unprivileged Nginx                             | Repeatable builds and same-origin reverse proxy                      |
| Quality        | Vitest, Supertest, Playwright, ESLint, Prettier, GitHub Actions | Repeatable tests, checks and release automation                      |

### System architecture

```mermaid
flowchart TB
    Browser["USER BROWSER<br/>React SPA · TypeScript · TanStack Query"]

    subgraph Docker["DOCKER COMPOSE · Internal network"]
        direction TB
        Web["WEB CONTAINER · Port 8080<br/>Nginx · Static UI · Reverse proxy"]

        subgraph Backend["API CONTAINER · Express · Port 3000"]
            direction TB
            Middleware["HTTP MIDDLEWARE<br/>Origin guard · Session authentication<br/>Validation · Request logging · Error handling"]
            Controllers["ROUTES AND CONTROLLERS<br/>REST endpoints · Shared Zod contracts"]
            Services["DOMAIN SERVICES<br/>Auth · Notes · Taxonomy · Tasks<br/>Dashboard · Assistant"]
            Repositories["SQL REPOSITORIES<br/>Owner-scoped queries · Transactions"]
            Adapter["AI PROVIDER ADAPTER<br/>Bounded context · Structured output"]

            Middleware --> Controllers --> Services
            Services --> Repositories
            Services --> Adapter
        end

        subgraph Storage["DATA LAYER"]
            direction TB
            Migrate["MIGRATION CONTAINER<br/>One-shot SQL migration before API startup"]
            DB[("POSTGRESQL · Port 5432<br/>Users · Notes · Tasks · Taxonomy")]
            Volume[("PERSISTENT DATABASE VOLUME")]
            Migrate --> DB
            DB --- Volume
        end

        Web -->|API and health requests| Middleware
        Repositories -->|Parameterized SQL and connection pool| DB
    end

    Gemini["EXTERNAL AI PROVIDER<br/>Google Gemini API or Vertex AI"]
    Browser -->|HTTP / HTTPS| Web
    Adapter -->|Bounded prompt / structured JSON| Gemini
```

The browser talks only to Nginx, which serves the compiled UI and forwards API/health routes to Express. Database and API ports remain internal to Compose. PostgreSQL starts first; the migration service applies pending SQL migrations before API startup. The web waits for API readiness. The API alone communicates with Gemini; secrets never reach the browser.

### Backend request flow

1. Request ID, logging, JSON/body size limits and cookie parsing run at the application boundary.
2. Unsafe requests must send the configured `Origin`; the session middleware validates the opaque cookie on protected routes.
3. A route dispatches to a controller, which validates input with shared Zod contracts and invokes domain logic.
4. Services own business rules and transaction boundaries; repositories use parameterized, owner-scoped SQL.
5. Centralized error middleware returns a stable JSON error with a request ID. Unexpected failures do not expose stack traces or secrets.

### Repository structure

```text
apps/
  api/
    src/
      db/                 Pool, transactions, migrations, seed
      middleware/         Auth, origin, request IDs, errors
      modules/            Auth, notes, taxonomy, tasks, dashboard, assistant, health
        .../routes.ts     HTTP mapping
        .../controller.ts Request validation and response mapping
        .../service.ts    Business logic and transactions
        .../repository.ts SQL access where applicable
      app.ts              Express application factory
      server.ts           Startup and graceful shutdown
      openapi.ts          OpenAPI generation
    migrations/          Versioned SQL schema
  web/src/
    features/            Auth, overview, notes, tasks, assistant
    components/          Reusable UI components
    lib/                 HTTP client and query keys
packages/contracts/      Shared schemas and DTOs
e2e/                     Playwright journeys
scripts/                 Smoke, AI, migration and release checks
.github/workflows/       CI and versioned releases
docs/                    Deployment, AI evaluation, query plans, demo
```

## Database design

### Entity-relationship diagram

```mermaid
erDiagram
    USERS ||--o{ SESSIONS : holds
    USERS ||--o{ NOTES : owns
    USERS ||--o{ TASKS : owns
    USERS ||--o{ CATEGORIES : owns
    USERS ||--o{ TAGS : owns
    CATEGORIES o|--o{ NOTES : groups
    NOTES ||--o{ NOTE_TAGS : has
    TAGS ||--o{ NOTE_TAGS : labels
    USERS {
        uuid id PK
        text email UK
        text password_hash
        timestamptz created_at
    }
    SESSIONS {
        text token_hash PK
        uuid user_id FK
        timestamptz expires_at
        timestamptz created_at
    }
    CATEGORIES {
        uuid id PK
        uuid user_id FK
        text name
        int version
    }
    TAGS {
        uuid id PK
        uuid user_id FK
        text name
        int version
    }
    NOTES {
        uuid id PK
        uuid user_id FK
        uuid category_id FK
        text title
        text body
        int version
        tsvector search_vector
    }
    NOTE_TAGS {
        uuid user_id PK
        uuid note_id PK, FK
        uuid tag_id PK, FK
    }
    TASKS {
        uuid id PK
        uuid user_id FK
        text title
        text description
        text status
        text priority
        date due_date
        int version
        tsvector search_vector
    }
```

Domain tables also carry creation/update timestamps where appropriate. The [SQL migration](apps/api/migrations/001_initial.sql) is the authoritative schema. A `schema_migrations` metadata table records applied migrations.

- **Ownership:** protected queries require a session owner; composite foreign keys `(user_id, id)` prevent cross-account category and tag associations. Note/tag links use a composite primary key. Category names and tag names are case-insensitively unique per owner.
- **Indexing:** GIN indexes over generated `tsvector` columns support lexical search; B-tree owner/status/due-date and owner/updated-time indexes support filtered lists and dashboard queries. See [query-plan evidence](docs/query-plans.md).
- **Pagination:** bounded page sizes, allowlisted sort columns and stable ID tie-breakers. Offset pagination is intentionally simple; keyset pagination is a later optimization for very deep lists.
- **Concurrent writes:** notes/tasks/labels carry a version. For a mutation, the server locks the owned row in a transaction, checks the expected version, then updates it. A stale version returns HTTP 409; the client can reload instead of silently overwriting another edit. Note/tag associations are committed atomically, with taxonomy locks acquired before note locks.
- **Dates:** `DATE` represents task due dates; `APP_TIME_ZONE` determines overdue/today. Timestamp fields use `timestamptz`.

### Security and reliability

Passwords are hashed using Argon2id; random seven-day session tokens are stored only as SHA-256 digests and returned in HttpOnly, SameSite=Lax cookies (Secure on HTTPS). Logout revokes the session. Login and assistant routes are rate limited. There is no browser-stored bearer token. Structured Pino logs record method, route pattern, status, latency and request ID, not request bodies, tokens or note contents. Graceful SIGTERM/SIGINT shutdown stops accepting requests and drains database connections with a timeout. Database and application readiness are separate from model-provider availability.

## AI architecture

Folio uses retrieval-augmented generation (RAG) with PostgreSQL lexical retrieval, not an embedding store. Only authenticated, owner-scoped notes can reach the model.

**Optional feature not implemented: embedding-based semantic search.** Folio uses PostgreSQL full-text search and ranked lexical retrieval; it does not generate embeddings, store vectors or perform vector similarity queries. This keeps the assignment implementation lean and avoids introducing a separate embedding/indexing pipeline. The trade-off is that conceptually related notes without shared keywords may be missed.

```mermaid
sequenceDiagram
    participant UI as Assistant UI
    participant API as Assistant service
    participant DB as PostgreSQL
    participant LLM as Gemini
    UI->>API: Question with session cookie
    API->>API: Validate mode and question, then derive owner
    API->>DB: Owner-scoped full-text query, rank and limit 5
    DB-->>API: Matching notes
    alt No matching notes
        API-->>UI: Insufficient evidence (no model call)
    else Evidence found
        API->>API: Assemble bounded excerpts with local source IDs
        API->>LLM: Question, excerpts, grounding instructions, JSON schema
        LLM-->>API: Claims with source references and exact quotes
        API->>API: Validate schema, refs and exact quote membership
        API-->>UI: Grounded answer with clickable citations or abstention
    end
```

| Assistant mode    | Execution                                                                                                                                                                                           |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ask notes         | Extract up to eight query terms, retrieve up to five ranked owned notes, build excerpts up to 1,200 characters each, request structured factual claims and validate citations.                      |
| Summarize notes   | Read up to 12 recent owned notes, up to 4,000 characters each; disclose partial coverage and apply the same citation validation.                                                                    |
| Pending / overdue | Deterministic database queries, total count and first five tasks, no model call.                                                                                                                    |
| Create task       | Gemini proposes a validated structured draft using the configured calendar date. The user explicitly confirms via the normal authenticated task-create API; the model cannot write to the database. |

Prompt instructions treat retrieved content as untrusted data and prohibit unsupported claims. Returned IDs must match the supplied excerpts and each quote must appear exactly within its excerpt; invalid results abstain. The model uses a structured JSON schema, a bounded output and a 30-second timeout. No arbitrary tool calls or external retrieval are permitted. A provider failure returns `503 MODEL_UNAVAILABLE`, without affecting deterministic actions. Exact-quote validation does not prove logical entailment, so it reduces but cannot eliminate hallucinations. Lexical retrieval can miss synonyms; embedding-based semantic search is intentionally deferred.

## API reference

All domain APIs are under `/api/v1`. Swagger provides exact DTO definitions, query parameters and examples. For unsafe requests, include the configured `Origin` header; protected requests use the session cookie returned by login/registration.

| Method               | Path (relative to `/api/v1`)     | Purpose                                     |
| -------------------- | -------------------------------- | ------------------------------------------- |
| POST                 | `/auth/register`, `/auth/login`  | Create account / authenticate               |
| GET / POST           | `/auth/me` / `/auth/logout`      | Inspect or revoke session                   |
| GET / POST           | `/notes`, `/tasks`               | Filtered paginated list / create            |
| GET / PATCH / DELETE | `/notes/{id}`, `/tasks/{id}`     | Read, versioned update or delete            |
| GET / POST           | `/categories`, `/tags`           | List or create labels                       |
| PATCH / DELETE       | `/categories/{id}`, `/tags/{id}` | Versioned rename or delete                  |
| GET                  | `/dashboard`                     | Counts, recent notes and upcoming deadlines |
| POST                 | `/assistant/query`               | Explicit assistant mode                     |

For example, send `{"mode":"ask","question":"Where does the Sunrise run start?"}` to `/api/v1/assistant/query`. A note edit uses `PATCH /api/v1/notes/{id}` with `{"title":"New title","version":1}`. Versioned deletes pass `?version=1`. Common errors: 400 validation, 401 authentication, 403 origin, 404 missing/foreign resource, 409 duplicate or stale edit, 429 rate limit and 503 unavailable dependency. Responses carry stable error codes and request IDs.

## Host development

Install Node.js 22+ and PostgreSQL 16; create an empty database (separate from production). In `.env` configure `DATABASE_URL` to the host database, `APP_ORIGIN=http://127.0.0.1:5173`; the Vite proxy forwards API requests to port 3000.

```powershell
npm ci
npm run db:migrate
npm run dev
```

Open http://127.0.0.1:5173. For compiled API execution: `npm run build` then `npm run start -w @folio/api`. To seed synthetic data, set `DEMO_EMAIL` and `DEMO_PASSWORD` (10+ characters), build and run `npm run db:seed -w @folio/api` (or `docker compose run --rm -e DEMO_EMAIL -e DEMO_PASSWORD api npm run db:seed`). Seeding does not reset existing accounts.

## Testing

### Static checks and unit tests

```powershell
npm ci
npm run typecheck
npm run lint
npm run format:check
npm run build
npm run test:unit
```

Use `npm run lint:fix` and `npm run format` for corrective formatting. The original architecture plan and generated npm lockfile are excluded from Prettier.

### Integration and browser tests against isolated PostgreSQL

Create an empty test database ending in `_test` and substitute its local test credentials:

```powershell
$env:DATABASE_URL_TEST = 'postgresql://folio:local_password@localhost:5432/folio_test'
npm run db:migrate:test
npm run db:migrate:test # second execution should be a no-op
npm run test:integration
$env:DATABASE_URL = $env:DATABASE_URL_TEST
$env:APP_ORIGIN = 'http://127.0.0.1:5173'
npx playwright install chromium
npm run test:e2e
```

The integration suite refuses databases without the `_test` suffix. Browser and smoke tests create synthetic accounts; use an isolated test/demo deployment for testing.

### Live Docker and Gemini acceptance

With the regular Compose stack built and a Gemini key configured:

```powershell
npm run test:ai                 # real model without DB or HTTP server
npm run test:live -- --require-ai
$env:PLAYWRIGHT_BASE_URL = 'http://localhost:8080'
$env:PLAYWRIGHT_EXTERNAL_SERVER = '1'
npm run test:e2e
npm run test:release            # isolated deployment and rollback rehearsal
```

`npm run diagnose:ai` separately checks model lookup, generation and structured output, with sanitized diagnostics. The live acceptance script tests ownership, CRUD, concurrency, dashboard, note grounding and explicit task confirmation; it removes synthetic domain records (empty accounts remain). Without `--require-ai`, provider unavailability is an explicit skip, not a pass.

| Verification                              | Result                                                             |
| ----------------------------------------- | ------------------------------------------------------------------ |
| Typecheck, lint, format, production build | Passed                                                             |
| Unit tests                                | 21/21 passed                                                       |
| Real PostgreSQL integration tests         | 7/7 passed                                                         |
| Playwright workspace journey              | 1/1 passed                                                         |
| Live Gemini and Compose acceptance        | All four AI scenarios and core APIs passed (owner-observed)        |
| Manual end-to-end acceptance              | Passed (owner-observed)                                            |
| Release rehearsal                         | Persistence, versioned update and rollback passed (owner-observed) |

See the [progress tracker](progress-tracker.md) and [AI evaluation](docs/ai-evaluation.md) for scope and limitations. The [verified GitHub Actions CI run](https://github.com/Marzooq13579/Folio/actions/runs/52568499158) passed the full workflow, including browser tests and Docker smoke checks. Subsequent run status is available in [GitHub Actions](https://github.com/Marzooq13579/Folio/actions).

## Deployment and CI/CD

```mermaid
flowchart LR
    Push["Push / pull request"] --> CI["Install, format, lint, typecheck, build, unit tests"]
    CI --> DB["Disposable PostgreSQL: migrate and integration"]
    DB --> E2E["Playwright browser journey"]
    E2E --> Smoke["Compose build, health and smoke"]
    Tag["Version tag v*"] --> Verify["Reuse CI verification"]
    Verify --> Publish["Publish tagged API and web images to GHCR"]
    Publish --> Deploy["Production Compose with versioned image refs"]
```

- `.github/workflows/ci.yml`: automated build and tests. The Ubuntu 24.04 runner is pinned for compatibility with Playwright 1.51; the first remote CI run reached the browser installation step but failed on Ubuntu 26.04 selected by `ubuntu-latest`.
- `.github/workflows/release.yml`: on `v*` tags, verify, build and publish versioned image pairs to GitHub Container Registry. This config is provided; remote registry publication is not claimed.
- `compose.prod.yaml`: selects immutable `API_IMAGE` and `WEB_IMAGE` references rather than rebuilding on the deployment host. TLS terminates at the ingress; configure exact HTTPS origin, trusted proxy count and private secrets.
- Migrations use a PostgreSQL advisory transaction lock, apply numbered SQL only once and gate API startup. Prefer backward-compatible expand/contract changes; never edit an applied migration.
- Rollback uses the prior known-good image pair, retains the named volume, and reruns readiness/smoke. Schema compatibility is required; for an incompatible schema use a corrective migration or tested backup restore.

The production workflow was rehearsed locally instead of deploying to a paid cloud project. The rehearsal uses disposable Compose projects and metadata-distinct images; it verifies deployment mechanics and persistence, not arbitrary historical schema compatibility. See [deployment and rollback instructions](docs/deployment.md) for exact commands.

## Decisions and trade-offs

| Decision                                                    | Rationale and trade-off                                                                                                               |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Modular monolith instead of microservices                   | Clear responsibilities with a single API deployment; fewer distributed-system failure modes. Can split modules if justified by scale. |
| PostgreSQL instead of separate search/vector infrastructure | Relational constraints, transactions, search and dashboard queries in one service; lexical retrieval may miss synonyms.               |
| SQL repositories + shared Zod contracts                     | Transparent SQL and consistent validation; explicit migrations and shared-package build order.                                        |
| DB-backed opaque sessions instead of JWTs                   | Simple revocation and no client bearer-token storage; requires a DB lookup per request.                                               |
| Optimistic versions plus row locks                          | Prevent lost updates and maintain atomic links; conflicting edits require a reload/retry.                                             |
| Bounded grounded AI and deterministic task reads            | Lower cost and inspectable evidence; limited context and no guarantee of entailment. Writes require explicit confirmation.            |
| Compose and tagged image deployment                         | Repeatable local and production workflow without cloud credentials; no hosted demo or automated cloud rollout claimed.                |

Further detail: [architectural decisions](decisions.md) and [historical architecture proposal](ARCHITECTURE.md). The original plan is retained for context; this README and the current source describe the shipped implementation. Potential future improvements are embedding-backed retrieval, keyset pagination, stronger semantic entailment evaluation and centralized metrics/tracing if scale warrants them.

## Submission and demo

| Deliverable                 | Location                                                                                    |
| --------------------------- | ------------------------------------------------------------------------------------------- |
| Source code                 | [Folio GitHub repository](https://github.com/Marzooq13579/Folio)                            |
| Working demo                | Local Compose walkthrough in [docs/submission.md](docs/submission.md); no cloud URL claimed |
| README and execution        | This document                                                                               |
| Architecture and ER diagram | HLD and database design above                                                               |
| Containers and CI/CD        | Dockerfiles, `compose.yaml`, `compose.prod.yaml`, `.github/workflows/`                      |
| API documentation           | `/api/docs` and `/api/openapi.json`                                                         |
| Deployment and rollback     | [docs/deployment.md](docs/deployment.md)                                                    |
| Architectural decisions     | [decisions.md](decisions.md)                                                                |

For a short demo: register a synthetic user, create and search notes, move a task across the board, ask a grounded question, open the cited note, request an unsupported fact, summarize notes, prepare and confirm a task draft, then show Swagger and the release-rehearsal output. Never include credentials or private notes in a recording.

### AI tool disclosure

ChatGPT assisted with architecture planning, implementation, debugging, test automation and documentation. The implementation was reviewed against the assignment and validated through automated tests and an owner-run manual acceptance journey. Gemini is the runtime model provider, separate from the coding assistant.
