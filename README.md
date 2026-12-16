<div align="center">
  <br>
  <img src="frontend/public/assets/mark.svg" width="96" height="96" alt="Intervia">
  <h1>Intervia</h1>
  <p><strong>🗓️ A private interview tracker built with React, TypeScript, Java and Spring Boot.</strong></p>
  <p>Track applications from first contact to final offer. Expand a company to see its open roles, upcoming interviews and feedback.</p>
  <p>
    <a href="https://intervia.zuf.uk/">🌐 Open Intervia</a> ·
    <a href="#container-images">📦 Image</a> ·
    <a href="#preview">📸 Preview</a> ·
    <a href="#quick-start">🚀 Quick Start</a> ·
    <a href="frontend/">🎨 Frontend</a> ·
    <a href="backend/">⚙️ Backend</a> ·
    <a href="#api">📖 API</a> ·
    <a href="#testing">🧪 Testing</a>
  </p>
  <p>
    <a href="https://github.com/Sunagatov/Intervia/actions?query=branch%3Adevelop"><img alt="CI on develop" src="https://img.shields.io/github/actions/workflow/status/Sunagatov/Intervia/ci.yml?branch=develop&amp;style=flat-square&amp;logo=githubactions&amp;label=CI"></a>
    <a href="https://github.com/Sunagatov/Intervia/commits/develop/"><img alt="Last commit on develop" src="https://img.shields.io/github/last-commit/Sunagatov/Intervia/develop?style=flat-square&amp;logo=github"></a>
    <a href="https://github.com/Sunagatov/Intervia/issues"><img alt="Open issues" src="https://img.shields.io/github/issues/Sunagatov/Intervia?style=flat-square&amp;logo=github"></a>
    <a href="LICENSE"><img alt="MIT licence" src="https://img.shields.io/badge/license-MIT-6558d9?style=flat-square"></a>
  </p>
  <p>
    <a href="frontend/package.json"><img alt="React 19" src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&amp;logo=react"></a>
    <a href="frontend/tsconfig.json"><img alt="TypeScript 7" src="https://img.shields.io/badge/TypeScript-7-3178C6?style=flat-square&amp;logo=typescript"></a>
    <a href="backend/pom.xml"><img alt="Java 25" src="https://img.shields.io/badge/Java-25-ED8B00?style=flat-square&amp;logo=openjdk"></a>
    <a href="backend/pom.xml"><img alt="Spring Boot 4" src="https://img.shields.io/badge/Spring_Boot-4-6DB33F?style=flat-square&amp;logo=springboot"></a>
    <a href="backend/src/main/resources/db/schema.sql"><img alt="PostgreSQL 17" src="https://img.shields.io/badge/PostgreSQL-17-4169E1?style=flat-square&amp;logo=postgresql"></a>
  </p>
  <p>
    <a href="https://buymeacoffee.com/lucky_1uck">
      <img src="https://img.shields.io/badge/Support_the_project-FFDD00?style=for-the-badge&amp;logo=buymeacoffee&amp;logoColor=black" alt="Support the project" width="260" height="40">
    </a>
  </p>
</div>

---

<a id="preview"></a>

## 📸 Preview

<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/intervia-board-dark.png">
    <img src="docs/assets/intervia-board-light.png" width="100%" alt="Orbit Finch has two applications. The Platform Engineer role shows two passed interviews and a scheduled system design round.">
  </picture>
  <p><em>The interview board with fictional applications. View in <a href="docs/assets/intervia-board-light.png">light</a> or <a href="docs/assets/intervia-board-dark.png">dark</a> mode.</em></p>
</div>

---

## 🤔 What is this?

Intervia keeps a job search organised around **companies → applications → interview stages**. Each application has its own timeline, contacts and notes, even when you apply for several roles at the same company.

In **Contacts** and **Companies**, press `/` to search. Choose a name to see linked applications and interview stages. On a phone, **Back** returns to the same search and scroll position. Owners can stage company name approvals under **Review** and undo them before choosing **Save decisions**. Intervia saves all selected decisions together. Only approved names enter the shared catalogue.

Use **Settings** to follow the system theme or choose light or dark mode, switch languages, manage interview options and import or export CSV files.

Use **Department**, **Team** and **Grade** to distinguish positions. Enter a **Referral person** or pick a name from your contacts. When the name matches exactly one contact, the editor links that contact to the application. Paste the URL of a conversation into **Gmail thread** to open it from the application later. The link requires access to the mailbox.

Open **Upcoming interviews** to prepare for the next round. Choose an **Interview format** for each stage. After the interview, record the questions, score and feedback. Use **Waiting for feedback** to find the applications that need a follow-up.

The owner can sign in with a password. When [Google sign-in](#google) is enabled, only the owner can sign in with their verified Google account. The [local setup](#quick-start) gives you your own empty board.

---

## 📊 Repository Ecosystem

| Component | Responsibilities | Start here |
|---|---|---|
| 🎨 [Frontend](frontend/) | Renders the board, filters rows, edits records and previews CSV imports. | [Board](frontend/src/Board.tsx) · [Editor](frontend/src/Editor.tsx) · [CSV](frontend/src/Exchange.tsx) |
| ⚙️ [Backend](backend/) | Authenticates users, isolates boards, validates commands and saves changes in PostgreSQL transactions. | [Access](backend/src/main/java/app/Access.java) · [API](backend/src/main/java/app/Api.java) · [Board](backend/src/main/java/app/Board.java) |
| 🗄️ [Database](backend/src/main/resources/db/) | Stores the workspace, company catalogue, contacts, preferences and request IDs for retries. | [Liquibase schema](backend/src/main/resources/db/schema.sql) |
| 📦 [Build](Dockerfile) | Builds the React client, packages it into the Spring Boot JAR and runs both on one origin. | [Dockerfile](Dockerfile) · [CI workflow](.github/workflows/ci.yml) |

**How an edit gets saved**

1. Change a stage in the [editor](frontend/src/Editor.tsx). Existing records autosave after a 350 ms pause. Select **Create** to save a new record.
2. The [client](frontend/src/transport.ts) queues the change with the board revision and a unique request ID. Retries reuse that ID.
3. The [server](backend/src/main/java/app/Board.java) locks the workspace revision, [validates the fields](backend/src/main/java/app/Rules.java) and returns the updated board. If another tab saved first, copy your draft before reloading and reconciling the changes.

---

<a name="container-images"></a>

## 📦 Linux AMD64 image

The [v2026.12.15 release](https://github.com/Sunagatov/Intervia/releases/tag/v2026.12.15) includes an `images.lock.json` file with the exact source revision and image digests.

```sh
docker pull ghcr.io/sunagatov/intervia:2026.12.15
```

This image serves the React client and the Spring Boot API together. Follow the [PostgreSQL and owner setup](#quick-start) before starting it. Supply credentials at runtime.

**GitHub Packages** · [intervia](https://github.com/users/Sunagatov/packages/container/package/intervia)

<a id="quick-start"></a>

## 🚀 Quick Start

> Use **Bash**, **Node.js 26**, **Java 25**, **Maven 3.10** and **Docker**. The example binds both services to the local machine. Keep the same terminal open so the database password and owner ID stay available.

**1. Build the frontend, then package the backend.**

```bash
git clone --branch develop https://github.com/Sunagatov/Intervia.git
cd Intervia
npm --prefix frontend ci --ignore-scripts
npm --prefix frontend run build
mvn -f backend/pom.xml verify
```

**2. Start a disposable PostgreSQL database.**

```bash
export POSTGRES_PASSWORD="$(node -p 'crypto.randomUUID()')"
docker run -d --name intervia-readme-db -p 127.0.0.1:15438:5432 \
  -e POSTGRES_USER=board -e POSTGRES_DB=board -e POSTGRES_PASSWORD postgres:17-alpine
for attempt in {1..30}
do
  docker exec intervia-readme-db pg_isready -h 127.0.0.1 -U board -d board >/dev/null 2>&1 && break
  sleep 1
done
docker exec intervia-readme-db psql -U board -d board -c 'CREATE SCHEMA intervia'
```

**3. Choose a local password and start Intervia.** The helper container generates a bcrypt hash. Enter the password when prompted and keep it for the browser.

```bash
export DB_URL='jdbc:postgresql://127.0.0.1:15438/board?currentSchema=intervia'
export DB_USER=board DB_PASSWORD="$POSTGRES_PASSWORD"
export OWNER_EMAIL=board@example.test OWNER_ID="$(node -p 'crypto.randomUUID()')"
read -rs -p "Choose a local password (up to 72 UTF-8 bytes) " password
echo
OWNER_HASH="$(printf '%s\n' "$password" | docker run --rm -i httpd:2.4-alpine htpasswd -niBC 12 owner | cut -d: -f2)"
unset password
export OWNER_HASH
export SERVER_ADDRESS=127.0.0.1 SERVER_PORT=18084 SECURE_COOKIE=false MIGRATE=true
java -jar backend/target/intervia-1.0.0.jar
```

🌐 Open [Intervia](http://127.0.0.1:18084/) and sign in as `board@example.test` with the password you chose.<br>
🩺 Check [database health](http://127.0.0.1:18084/api/health) for `{"status":"ok"}`.

<details>
<summary><strong>Restart, rebuild or remove the local board</strong></summary>

Stop the JAR with Ctrl+C. Restart it in the same shell to keep the owner ID. Generating a new `OWNER_ID` opens a different workspace. To keep a board across shell sessions, store the original settings in a private secret manager.

After client changes, run `npm --prefix frontend run build` before `mvn -f backend/pom.xml package`. Restart the JAR so Spring Boot serves the new `frontend/dist` files.

The build runs the TypeScript 7 compiler through the `typescript-compiler` npm alias. ESLint still needs the TypeScript 6 API, so npm resolves it separately for `typescript-eslint`.

When you are finished with the disposable board, `docker rm -fv intervia-readme-db` removes the local database and its data. Close the shell to discard the temporary environment.

</details>

---

## 🛠️ Tech Stack

| Category | Technologies |
|---|---|
| 🖥️ [Client](frontend/package.json) | React 19, TypeScript 7, Vite 8, CSS, DOMPurify |
| ☕ [Server](backend/pom.xml) | Java 25, Spring Boot 4.2, Spring MVC, Spring JDBC, jsoup |
| 🔐 [Authentication](backend/src/main/java/app/Access.java) | Spring Security, bcrypt, HTTP sessions, CSRF protection, optional Google OpenID Connect |
| 🗃️ [Persistence](backend/src/main/resources/application.properties) | PostgreSQL 17, Liquibase, HikariCP |
| 🧪 [Quality](.github/workflows/ci.yml) | ESLint, Node test runner, Playwright, JUnit Jupiter, GitHub Actions |

---

## 📚 Guides & Features

- **[Organise the board](frontend/src/Board.tsx)** – Pin a company, hide a row or use Shift+F10 to open its menu. Duplicate a stage to reuse its details and contact links.
- **[Find an application](frontend/src/model.ts)** – Combine location, status, source and date filters. Date ranges require a date on the application or a matching stage. Salary thresholds use the selected currency. Custom statuses can count as active or closed.
- **[Explore company profiles](frontend/src/Editor.tsx)** – Search by current or former names, see the company logo and open its website or careers page. Links open in a new tab without sending the tracker address.
- **[Manage companies](backend/src/main/java/app/Board.java)** – Add a catalogue company or keep a new entry private while pending. Approval shares only the company name. Removing a personal entry preserves the catalogue.
- **[Schedule interviews](backend/src/main/java/app/Rules.java)** – Dates can stand alone. Times follow Europe/London. The spring clock change skips an hour, and both occurrences of an autumn minute display the same local time.
- **[Customise the view](frontend/src/main.tsx)** – Switch between English and Russian or light and dark mode. Print the visible board.

<details>
<summary><strong>Import and export CSV files</strong></summary>

The [CSV reader](frontend/src/csv.ts) accepts UTF-8 files up to 5 MiB. Only `Company` and `Position` are required. If you include `Type`, use `Application` for each row you want to import.

```csv
Company,Position,Status,Date,Priority,Job ID,Notes
Orbit Finch,Platform Engineer,In progress,2026-04-02,High,OF-204,Prepare system design questions
```

The preview matches company names first, then unique aliases. When two companies share an alias, use the current name in the file. Review duplicates before confirming. **Merge** updates only supplied, non-empty fields on a single matching application. Create another application to keep repeated attempts separate.

The optional application columns include `Department`, `Team`, `Grade`, `Referral person` and `Gmail thread`. The export also includes `Interview format` on stage rows. Import reads applications only. Treat exports as private because they can include hidden records, names and mailbox links. The report escapes formula-like cells and contains selected fields only. Use a database backup for a full restore.

</details>

---

<a id="api"></a>

## 📖 API

The [React client](frontend/src/transport.ts) and [Spring controllers](backend/src/main/java/app/Api.java) share a session cookie. Call `GET /api/session` first and send its `csrf` value in `X-CSRF-TOKEN` on every POST. Refresh the token after sign-in.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | Check database connectivity without exposing board data. |
| GET | `/api/session` | Read sign-in options, authentication state and the CSRF token. |
| GET | `/oauth2/authorization/google` | Begin owner Google sign-in when enabled. |
| POST | `/login` | Submit form fields `username` (the owner email) and `password`. |
| GET | `/api/board` | Load the signed-in user's records, catalogue, preferences and revision. |
| GET | [`/api/logos/{key}`](backend/src/main/java/app/Logos.java) | Read a private WebP icon as the signed-in owner. |
| POST | `/api/board` | Apply `commands` with a `revision` and a UUID in `request`. |
| POST | `/logout` | Invalidate the session and clear its cookie. |

A `profile` command updates an existing company by ID. Its `fields` may contain `name`, `aliases`, `industry`, `website`, `careers` and `logoKey`. A batch of profiles succeeds or fails as one revision. It leaves applications, contacts and interview stages intact.

The optional logo mirror uses a read-only directory (`LOGO_DIRECTORY`, default `/app/company-logos`). Each file is named `<sha256>.webp` and limited to 64 KiB. PostgreSQL stores the digest. The client requests images from Intervia and shows initials if an image is missing. Keep company files, private bucket credentials and the mirror outside source control.

A missing session on a board read returns `401`. An invalid CSRF token returns `403`. A stale revision returns `409` and invalid field values return `422`. Keep the tab open while retrying an interrupted save.

<a id="google"></a>

### Owner Google sign-in

1. In [Google Auth Platform](https://console.cloud.google.com/auth/clients), create a **Web application** OAuth client. Register the exact HTTPS redirect URI `https://your-host/login/oauth2/code/google`. Set the audience and add test users if the app is in testing.
2. Store the client ID and secret in the server's secret manager. Set `ORIGIN` to the HTTPS origin without a trailing slash. Enable the `google` profile and restart the server. Leave this profile off for password-only access.
3. Choose **Continue with Google**. Only the configured owner can open the board. Both sign-in methods use the same workspace. Earlier member data is preserved and inaccessible.

Spring Security verifies the ID token and the authorization code flow uses PKCE, state and a nonce. The app requests only `openid` and `email`. The verified email must match the configured owner. A configured subject must also match. The configured owner retains the password workspace. Only the owner can approve catalogue names or read the private logo mirror.

<details>
<summary><strong>Owner configuration and deployment</strong></summary>

| Setting | Purpose |
|---|---|
| `DB_URL`, `DB_USER`, `DB_PASSWORD` | PostgreSQL JDBC connection and credentials for the `intervia` schema. |
| `OWNER_ID`, `OWNER_EMAIL` | A stable random UUID and the owner's verified email. Preserve both across deployments. |
| `OWNER_HASH` | A bcrypt password hash with cost 12–15 for password sign-in. |
| `SPRING_PROFILES_ACTIVE=google` | Enables [Google sign-in](backend/src/main/resources/application-google.properties) once the provider is configured. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `ORIGIN` | Web client credentials and the public origin used in the redirect URI. Keep the secret on the server. |
| `GOOGLE_SUBJECT` | Pin the owner's Google account ID (`sub`). When pinned, both ID and verified email must match. Without a pin, only an exact verified `@gmail.com` owner address can access the owner workspace through Google. Other domains require a pin for owner login through Google. |

Build from the repository root with `docker build --build-arg REVISION="$(git rev-parse HEAD)" -t intervia:local .`. The runtime uses UID 10001. Run the image once with migration credentials, `MIGRATE=true` and `MIGRATE_ONLY=true`. Then run the service with migrations disabled and a separate role limited to application data. Limit database connections and verify the server certificate.

Use HTTPS and secure cookies outside loopback. Allow only the reverse proxy to reach the service. Replace forwarded headers, enforce the canonical host, bypass caching and exclude cookies and request bodies from logs. Sessions expire after eight hours of inactivity. Rotate the password hash and restart to revoke sessions. The app keeps board data and session tokens out of browser local storage.

</details>

---

<a id="testing"></a>

## 🧪 Testing

Run these checks from the repository root after building the frontend. The database suite includes [a local OpenID Connect provider](backend/src/test/java/app/GoogleLoginTest.java) that exercises signed tokens, callback failures, owner access, logout and rejection of unrelated Google accounts. It needs no external credentials.

```bash
npm --prefix frontend run lint
npm --prefix frontend test
mvn -f backend/pom.xml test
```

<details>
<summary><strong>Include PostgreSQL integration tests</strong></summary>

The [database suite](backend/src/test/java/app/BoardTest.java) skips unless `TEST_DB_URL` points to a loopback database named `intervia_test`. Stop the local JAR with Ctrl+C and run these commands once in the quick-start shell. The tests write synthetic records to a separate database.

```bash
docker exec intervia-readme-db createdb -U board intervia_test
docker exec intervia-readme-db psql -U board -d intervia_test -c 'CREATE SCHEMA intervia'
export TEST_DB_URL=jdbc:postgresql://127.0.0.1:15438/intervia_test
export TEST_DB_USER="$DB_USER" TEST_DB_PASSWORD="$DB_PASSWORD"
mvn -f backend/pom.xml verify
```

For later runs in the same shell, repeat just the Maven command.

</details>

<details>
<summary><strong>Run the browser tests with Chromium</strong></summary>

Start the local JAR with the disposable board and `board@example.test`. In another Bash terminal at the repository root, enter the same local password. If Chromium is already installed, set `CHROMIUM_PATH` to its executable and skip the install command.

```bash
(cd frontend && npx playwright install chromium)
read -rs -p "Local board password " TEST_PASSWORD
echo
TEST_PASSWORD="$TEST_PASSWORD" npm --prefix frontend run e2e
unset TEST_PASSWORD
```

[Playwright](frontend/e2e/board.spec.ts) exercises sign-in, keyboard and touch controls, save recovery, concurrent edits, CSV exchange and language settings. The tests change board data. If repeated local runs trigger a `429` on sign-in, wait a minute before rerunning the suite.

</details>

---

## 📁 Project Structure

```text
Intervia/
├── 🎨 frontend/
│   ├── src/                 # Board, forms, filters and API client
│   ├── tests/               # Domain and CSV tests
│   └── e2e/                 # Playwright browser flows
├── ⚙️ backend/
│   ├── src/main/java/app/   # Authentication, controllers and business rules
│   ├── src/main/resources/  # Spring configuration and Liquibase migrations
│   └── src/test/java/app/   # Validation and PostgreSQL tests
├── 📦 Dockerfile            # Combined client and server image
└── 🔄 .github/workflows/    # Continuous integration
```

---

## 🤝 Contributing

Start from [develop](https://github.com/Sunagatov/Intervia/tree/develop). For a UI change, check both themes and a narrow viewport. For a new field, update the [editor](frontend/src/Editor.tsx), [server validation](backend/src/main/java/app/Rules.java) and relevant [client](frontend/tests/) and [server](backend/src/test/java/app/) tests together. Use fictional records in examples, screenshots and bug reports.

---

## 📄 License

Intervia is available under the [MIT License](LICENSE).

---

## 📞 Contact

[Zufar Sunagatov](https://github.com/Sunagatov) · [Report an issue](https://github.com/Sunagatov/Intervia/issues)
