# Deployment and rollback

## Local development and release

1. Copy .env.example to .env; change credentials, set the exact public origin. For local Compose the origin is http://localhost:8080. PostgreSQL is internal, with a persistent volume.
2. Run docker compose up --build -d. Migration uses an advisory transaction lock and records each numbered migration once. A failed migration prevents API/web startup.
3. Run docker compose ps -a, docker compose logs migrate, npm run smoke (BASE_URL=http://localhost:8080). Inspect logs with docker compose logs api. The API logs method, route pattern, status, duration and request ID, not auth tokens, bodies or query values.
4. Production builds run unprivileged, use pinned image versions, and check DB readiness before web startup. TLS should terminate at the ingress; set APP_ORIGIN to the external HTTPS URL and TRUST_PROXY_HOPS to the actual trusted proxy count. Restrict ingress to trusted network/proxy. Store secrets outside Git.
5. CI tests and builds all workspaces, migrates disposable PostgreSQL, executes integration and Playwright tests, starts Compose and runs the smoke test. A v\* Git tag triggers tagged API and web images in GHCR after tests and smoke. No deployment credentials are needed for the local release configuration.

## Versioned local rehearsal

Build and tag images, then create a release .env file separate from the development database (unique Compose project and port).

```powershell
docker compose --env-file .env.example build
docker tag folio-api:local folio-api:v1.0.0
docker tag folio-web:local folio-web:v1.0.0
$env:API_IMAGE='folio-api:v1.0.0'
$env:WEB_IMAGE='folio-web:v1.0.0'
$env:WEB_PORT='8081'
$env:APP_ORIGIN='http://localhost:8081'
docker compose --env-file .env.example -f compose.prod.yaml up -d
$env:BASE_URL='http://localhost:8081'
npm run smoke
```

Remote deployment: use the GHCR image tags/digests instead of local image names and pull before up. Set the exact HTTPS origin and private secrets. Prefer immutable release tags/digests. Before upgrading, back up PostgreSQL (pg_dump) to secure storage. Validate a backup restoration on a separate database.

## Migration and rollback

- Prefer additive/backward-compatible migrations (expand, deploy, contract later). Never edit an applied migration.
- Roll back application images by supplying the previous known-good API_IMAGE and WEB_IMAGE and bringing Compose back up with that pair. Re-run smoke. Only roll back code if its schema is compatible with the deployed DB.
- If a migration is incompatible, use a tested forward corrective migration or restore backup during a planned maintenance window. Never run down -v on a database containing user data.
- Verify persistence: create a note, restart using compose down then up without -v, sign in and confirm note remains.

## Verification caveat

The owner verified Compose startup, persistence, versioned update and rollback. The full [GitHub Actions CI run #4](https://github.com/Marzooq13579/Folio/actions/runs/52568499158) passed, including Docker build/startup and smoke checks. No cloud deployment or remote image publication is claimed.

### Vertex AI ADC setup

Folio selects Vertex AI with ADC when the explicit Gemini Developer API key is empty and an authorized project is configured. Local Docker uses compose.adc.yaml as an opt-in read-only bind mount of the host credential JSON into the API, with GOOGLE_APPLICATION_CREDENTIALS pointing to the mounted path. The base Compose files contain no mount and remain compatible with CI and API-key use. Production should use a managed runtime identity where possible; never commit ADC credentials.

### Automated isolated release rehearsal

Once the standard Folio images have been built, run:

```powershell
npm run test:release
```

This uses a uniquely named disposable release project, available port, synthetic database and versioned local images. It verifies a synthetic note persists across container recreation, an image update and rollback, then removes only rehearsal resources. The two image versions differ in release metadata, not application behavior; this verifies the deployment mechanism rather than compatibility with a historical schema or feature release. No Gemini calls or external image publication are performed.
