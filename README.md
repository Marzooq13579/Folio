# Folio - personal knowledge workspace

A full-stack AI-powered knowledge management platform built for the Fitpage take-home assignment. Organize private notes with categories and tags, manage tasks on a Kanban board or list, inspect your overview, and ask a grounded AI assistant about your saved knowledge.

## Start the application (Docker)

Prerequisites: Docker Desktop with the Docker Compose plugin. From the repository root:

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
docker compose up --build -d
docker compose ps -a
```

On Linux/macOS use `cp .env.example .env`. Open **http://localhost:8080** and register a new account. Only the web port is published. PostgreSQL persists in the named volume; migrations run before the API starts. Check http://localhost:8080/health/ready and http://localhost:8080/api/docs for readiness and Swagger.

For AI, Folio supports both a Gemini Developer API key and Vertex AI Application Default Credentials (ADC). In your local `.env`, set `GEMINI_API_KEY` to your own key and `GEMINI_MODEL=gemini-3.5-flash-lite` (the example already selects this model). A nonblank key takes priority; otherwise set `GOOGLE_CLOUD_PROJECT` and `GOOGLE_CLOUD_LOCATION` (default global). The Developer API configuration was verified on the free tier; availability and quotas depend on your Google project. See the ADC setup below for the alternative. No key is needed for notes, tasks, or deterministic assistant task lookups. Model availability is separate from database readiness. Do not commit secrets. Use a genuinely strong URL-safe database password outside local development.

## Host development

Node 22+ and PostgreSQL 16 required. Create an empty DB and set local credentials in .env (use a separate database for tests). Set APP_ORIGIN to http://127.0.0.1:5173 for Vite/Playwright and DATABASE_URL to the local PostgreSQL connection string. The Vite proxy forwards /api and /health to the API on port 3000.

```powershell
npm ci
npm run db:migrate
npm run dev
```

Visit http://127.0.0.1:5173. Use `npm run build` and `npm run start -w @folio/api` for compiled API execution. Optional demo seed (explicit synthetic account): set DEMO_EMAIL and DEMO_PASSWORD (10+ characters) as runtime environment variables, build and run `npm run db:seed -w @folio/api`. In Compose pass the same variables with `docker compose run --rm -e DEMO_EMAIL -e DEMO_PASSWORD api npm run db:seed`. The seed will not reset existing accounts.

## Automated checks

```powershell
npm run typecheck
npm run lint
npm run format:check
npm run build
npm run test:unit
# Configure isolated database ending in _test, e.g. folio_test:
$env:DATABASE_URL_TEST = 'postgresql://folio:local_password@localhost:5432/folio_test'
npm run db:migrate:test
npm run db:migrate:test
npm run test:integration
$env:DATABASE_URL = $env:DATABASE_URL_TEST
$env:APP_ORIGIN = 'http://127.0.0.1:5173'
npx playwright install chromium
npm run test:e2e
# Against configured Compose deployment:
$env:BASE_URL = 'http://localhost:8080'
npm run smoke
```

Tests cover shared contracts, API health/docs, grounding and timezone, authentication, cross-account isolation, taxonomy, transactional writes, version conflicts, search, dashboard and assistant. The integration suite rejects non-test databases and cleans up its synthetic users. E2E and smoke create unique synthetic accounts; use an isolated test/demo deployment and delete its test data when finished. View actual verification results in [progress-tracker.md](progress-tracker.md).

## Design

```mermaid
flowchart LR
 Browser --> Web["Vite dev / Nginx"]
 Web --> API["Express app"]
 API --> Modules["Routes  controllers  services  repositories"]
 Modules --> DB[(PostgreSQL)]
 Modules --> Model["Gemini adapter"]
 Migration --> DB
 Contracts["Shared Zod contracts"] --> Browser
 Contracts --> API
```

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
```

- `apps/api`: Express app factory, separate lifecycle, modules, controllers, services, repositories, PostgreSQL migration.
- `apps/web`: React/Vite, TanStack Query, React Router, responsive design.
- `packages/contracts`: Shared validation and typed DTOs.
- `docs`: deployment and assistant evaluation; `decisions.md` records architectural trade-offs.
- `ARCHITECTURE.md`: original implementation plan, preserved unchanged.
- `.github/workflows`: CI with real PostgreSQL, browser tests, Docker startup and smoke; release on version tags.

API documentation generated from schemas at `/api/openapi.json` and `/api/docs`. Unsafe API requests need Origin matching APP_ORIGIN. Login returns an HttpOnly session cookie. Note and task PATCH and DELETE require the current version; 409 indicates a stale edit. See [docs/deployment.md](docs/deployment.md) for deployment and rollback.

## Code quality and submission

ESLint checks TypeScript and Prettier enforces consistent formatting for source, tests, scripts and supported configuration/documentation files. Run `npm run lint:fix` and `npm run format` to apply fixes; CI runs the non-mutating checks. The original architecture plan and npm-generated lockfile are excluded from formatting.

- [Requirements and demo checklist](docs/submission.md): assignment coverage and a short local demo walkthrough.
- [Progress tracker](progress-tracker.md): implementation and verification evidence (including owner-reported tests).
- [Trade-offs](decisions.md), [deployment and rollback](docs/deployment.md), and [AI evaluation](docs/ai-evaluation.md).

The application has been demonstrated locally using Docker. A public deployment is not required by the assignment when cloud access is unavailable. A repository link and reviewer access must be supplied separately at submission; do not include `.env`, credentials, archives, generated builds, or test data. No cloud deployment or remote CI run is claimed merely because configuration exists.

## AI usage and limitations

ChatGPT assisted with architecture, implementation, testing, and documentation. The user retains code ownership and should review the migration, auth boundaries and results before submission.

Note Q&A uses owner-scoped PostgreSQL lexical retrieval, up to five bounded excerpts and a single structured model call. Source IDs and exact quotes are validated server-side. Quote verification alone cannot establish entailment; the assistant may miss synonymous queries or relevant content outside an excerpt. No external tools or model-driven writes. The assistant also summarizes up to 12 recent notes (up to 4,000 characters per note, with partial coverage disclosed) and turns a natural-language instruction into a validated task draft. The user must confirm before the ordinary authenticated task endpoint saves it. Embedding-based semantic search remains optional and out of scope. See [docs/ai-evaluation.md](docs/ai-evaluation.md).

### Live acceptance test

With your chosen Gemini authentication configured, rebuild the changed images and run (use the ADC Compose command below instead of the first line for local ADC):

```powershell
docker compose up --build -d
docker compose ps -a
npm run test:live -- --require-ai
$env:PLAYWRIGHT_BASE_URL = "http://localhost:8080"
$env:PLAYWRIGHT_EXTERNAL_SERVER = "1"
npm run test:e2e
```

The live test creates two synthetic accounts, tests ownership, CRUD/search, dashboard, grounded Q&A, abstention, collection summary and task draft confirmation, then deletes its notes/tasks/taxonomy records and logs out (empty test accounts remain). Use a test/demo environment. Without --require-ai, a model-unavailable error is reported as an explicit AI skip, not a pass.

### Vertex AI using local ADC (Windows)

Leave GEMINI_API_KEY blank. Set GOOGLE_CLOUD_PROJECT to your authorized project, GOOGLE_CLOUD_LOCATION=global, and GEMINI_MODEL to a model available in the selected Vertex AI project. Unset GOOGLE_API_KEY if it is set. If existing ADC is missing or expired, sign in using gcloud auth application-default login in your local terminal.

```powershell
$env:ADC_FILE = Join-Path $env:APPDATA "gcloud/application_default_credentials.json"
docker compose -f compose.yaml -f compose.adc.yaml up --build -d
npm run test:live -- --require-ai
```

The optional Compose override mounts the existing credential file read-only into the API container only. Never place the ADC JSON in the repository or build context. For cloud-hosted production, prefer the runtime's attached service identity / ADC rather than a local user credential mount. The readiness field modelConfigured reports configuration only, not successful provider authentication.

### Verify AI locally before Docker

Run `npm run test:ai` from the project root. It builds the API and directly exercises the configured Gemini provider with synthetic notes and task instructions, without a database, HTTP server, or Docker. Checks grounded Q&A, unsupported-query abstention, summary and validated task draft. The logger emits only allowlisted failure categories and numeric status; it never logs prompts, tokens or credentials.

If test:ai fails, run `npm run diagnose:ai`. This checks ADC access-token issuance without printing the token, then plain model generation and simple JSON-schema generation separately. It uses synthetic requests only and prints a redacted, bounded error message for troubleshooting.

