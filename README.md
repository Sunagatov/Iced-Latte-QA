# Iced Latte QA

Python API and database checks for the Iced Latte coffee marketplace, with Allure reports and a separate Selenium UI suite.

<p>
  <a href="https://buymeacoffee.com/lucky_1uck">
    <img src="https://img.shields.io/badge/Support_the_project-FFDD00?style=for-the-badge&amp;logo=buymeacoffee&amp;logoColor=black" alt="Support the project" width="260" height="40">
  </a>
</p>

## Coverage areas

[API tests](tests) cover authentication, registration, products, users, carts,
favourites and reviews. The [UI directory](UI) contains browser tests.

**Stack:** Python · pytest · Requests · PostgreSQL/psycopg2 · Allure · Selenium

## Install

Use a Python virtual environment and the pinned dependencies:

```bash
python -m venv .venv
# macOS/Linux:
source .venv/bin/activate
# Windows PowerShell instead: .venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
```

## Configure a test environment

The suite makes real API calls and creates, changes and deletes test data.
Point it at a dedicated backend and matching test database.

| Configuration location | What to configure |
| --- | --- |
| `configs.py` | `HOST`, test-user/mailbox settings, `DEFAULT_PASSWORD` and `JWT_SECRET` |
| `data/data_for_auth.py` | PostgreSQL fields (`HOST_DB`, `PORT_DB`, `DB_NAME`, `DB_USER`, `DB_PASS`) and SSH-tunnel settings used by fixtures |
| [tests/conftest.py](tests/conftest.py) | Fixture imports showing which settings a test group requires |

Email-registration and recovery tests also need usable test mailboxes and IMAP
access. Configure local values without publishing credentials.

## Optional local backend

The repository provides a Bash script and Compose file for a backend image,
PostgreSQL and MinIO. It needs Docker, the legacy `docker-compose` command,
`curl`, Git and Python 3. Windows users can run it through WSL or a suitable Bash environment.

```bash
bash start_be.sh
# Or choose an available backend image tag:
bash start_be.sh <image-tag>
```

The script runs `down -v` before starting the stack, deleting the QA stack's
existing volumes. Use it only with disposable local QA data. It selects a Docker
Hub tag, so it does not necessarily run the newest backend source commit.

Swagger: `http://localhost:8083/api/docs/swagger-ui/index.html`.

```bash
docker-compose -f docker-compose.local.yml logs --tail 500
```

## Run tests and view reports

Install the [Allure command-line tool](https://allurereport.org/docs/gettingstarted/installation/)
separately from the Python plugin.

```bash
python -m pytest tests --alluredir=allure_report --clean-alluredir
allure serve allure_report
```

Run a smaller group while developing, for example `python -m pytest tests/product`.
Browser tests under `UI` need their browser/driver setup in addition to the API environment.

## Repository map

- [framework](framework): API clients, assertions, queries and helpers.
- [data](data): test inputs and environment-specific configuration.
- [tests](tests): API test cases and fixtures.
- [UI](UI): Selenium tests.

## Contribution checks

```bash
pre-commit install
pre-commit run --all-files
```

## Database inspection

Use your IDE's PostgreSQL tools or Database Navigator with the connection values
from your local QA configuration. The existing [setup screenshot](db_navigator_setup.png)
and [database-browser screenshot](db_navigator.png) illustrate the interface.

## License

See [LICENSE](LICENSE). Backend source: [Iced-Latte](https://github.com/Sunagatov/Iced-Latte).

## ☕ Support the project

If this project helps you learn or build, you can support its development.

<p>
  <a href="https://buymeacoffee.com/lucky_1uck">
    <img src="https://img.shields.io/badge/Support_the_project-FFDD00?style=for-the-badge&amp;logo=buymeacoffee&amp;logoColor=black" alt="Support the project" width="260" height="40">
  </a>
</p>
