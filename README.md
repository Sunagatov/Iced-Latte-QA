# Intervia

Intervia tracks applications and interview rounds on a single expandable board. One explicitly configured owner can sign in. There is no registration or default user. Records, contact links, private notes, preferences and custom vocabulary live in PostgreSQL.

## Repository layout

- [frontend/](frontend/) contains the React and TypeScript client, its package lock, unit tests and Playwright flows.
- [backend/](backend/) contains the Java and Spring Boot API, Maven build, Liquibase migrations and PostgreSQL tests.
- The root Dockerfile builds both directories into one image. The server packages the client from `frontend/dist` and serves it alongside the API on the same origin.

## Local development

Use Java 21, Maven 3.9, Node 24 and PostgreSQL 17. Point the service at an empty development database. In that database, create the schema with `CREATE SCHEMA intervia;` as its development owner. Keep local environment values outside the checkout.

1. In `frontend/`, run `npm ci --ignore-scripts && npm run lint && npm test && npm run build`.
2. From the repository root, run `mvn -f backend/pom.xml verify`. Rebuild the client before packaging any UI changes.
3. Set the variables below in a private shell. Generate the password hash interactively with `htpasswd -nBC 12 owner` and store only the bcrypt portion after the colon as `OWNER_HASH`. Passwords must fit in 72 UTF-8 bytes. Use a random unique password stored in a password manager.
4. For the local database only, set `MIGRATE=true`, `SERVER_ADDRESS=127.0.0.1`, `SERVER_PORT=18084` and `SECURE_COOKIE=false`. Run `java -jar backend/target/intervia-1.0.0.jar`. Open <http://127.0.0.1:18084/> and sign in.

| Variable | Value |
| --- | --- |
| DB_URL | `jdbc:postgresql://127.0.0.1:5432/board?currentSchema=intervia` for a local database |
| DB_USER, DB_PASSWORD | Credentials for this instance |
| OWNER_ID | Stable random UUID generated once for this owner |
| OWNER_EMAIL | Verified address, for example `board@example.test` locally |
| OWNER_HASH | bcrypt hash with cost 12 through 15 |
| SPRING_PROFILES_ACTIVE | Optionally `google` after provider setup |
| GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_SUBJECT, ORIGIN | Required for Google. Use the verified subject, exact email and HTTPS origin without a trailing slash. Register `/login/oauth2/code/google` on this origin. |

Use TLS and secure cookies outside loopback. The proxy must replace forwarded headers, enforce the canonical host and bypass caching. Permit only the proxy to reach the service. Disable request body and cookie logging. The session expires after eight hours of inactivity. To rotate a password or revoke sessions, update the protected hash and restart the service. Preserve the owner UUID across deployments. Changing it selects a different private workspace.

## Data and persistence

The plus button adds an approved company or creates a pending personal entry. Approval shares only its name. Removing an association preserves the catalogue. Applications may repeat. Duplicating a stage copies all fields and contact links with a fresh identifier. Custom application statuses are explicitly classified as active or closed. Date-only entries stay date-only. Timed events use Europe/London wall time. The spring gap is invalid. Both occurrences of a repeated autumn minute share the same local display. The salary threshold compares only the selected currency.

The client sends versioned commands. A transaction locks the workspace revision for each mutation. A request ID deduplicates retries. On a conflict, copy the draft, reload and reconcile the newer version before editing again. Keep the tab open while recovering an interrupted save. No board records or session tokens are written to browser storage by the app.

CSV import accepts UTF-8 application rows up to 5 MiB. Include Company and Position. Optional columns are Status, Date (YYYY-MM-DD), Priority, Job ID and Notes. Type, when present, must be Application for a row to be included. Review duplicate choices carefully. Merge updates only supplied nonempty fields of one matching application. Repeated applications can always be created separately. CSV export includes hidden records and protects formula-like cells. It is a selected-field report. Use a database backup for recovery. Print uses the visible board. Native spreadsheet and word-processing formats, wider onboarding, historical migration and third-party integrations are future work.

## Verification and operations

- `mvn -f backend/pom.xml test` runs unit tests. For database coverage use a separate local database named `intervia_test` with an empty `intervia` schema. Set `TEST_DB_URL=jdbc:postgresql://127.0.0.1:5432/intervia_test`, `TEST_DB_USER` and `TEST_DB_PASSWORD`. Tests write synthetic rows. The database suite skips when the loopback URL is absent.
- Run `npm ci --ignore-scripts`, `npm run lint`, `npm test` and `npm run build` in `frontend/`. For browser tests install Chromium via `npx playwright install chromium` or set `CHROMIUM_PATH`. Start the built jar against disposable data as above using the local example email and a generated password. Set `TEST_PASSWORD` to that password in the test environment and run `npm run e2e`.
- Build with `docker build --build-arg REVISION="$(git rev-parse HEAD)" -t intervia:local .`. In a dedicated schema, run the image once with migration credentials, `MIGRATE=true` and `MIGRATE_ONLY=true`. Grant only application data privileges to the runtime role. Run the service with runtime credentials and migrations disabled. Use a bounded, encrypted connection and a verified CA. The container runs as UID 10001. `GET /api/health` checks the database without returning private data.
