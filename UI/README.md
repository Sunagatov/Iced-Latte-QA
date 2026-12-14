# Iced Latte browser tests

These Selenium tests cover the storefront, account settings and favourites.
Use a disposable test site and test accounts. The suite can change account data.
Review the site and user settings in `UI/configs.py` before running any tests.

## Install

Use a separate Python environment for the [UI dependencies](requirements.txt).
Install Chrome or Firefox with a compatible driver. Clipboard tests require a
desktop session with a clipboard provider such as `xclip` on Linux.

From the repository root, run the following in a POSIX shell.

```sh
python3.12 -m venv .venv-ui
. .venv-ui/bin/activate
python -m pip install -r UI/requirements.txt
python -m pip check
```

## Run a browser test

```sh
python -m pytest -c UI/pytest.ini UI/test_main_page.py --browser_name=chrome --language=en
```

Use `--browser_name=firefox` to switch browsers. The [browser fixture](conftest.py)
sets the preferred language. Replace the test filename with `UI` for the full suite.

[pytest.ini](pytest.ini) clears the previous Allure output before each run.
Install the [Allure CLI](https://allurereport.org/docs/v2/install/) and run
`allure serve allure_report` from the repository root to open the latest results.

See the [API test guide](../README.md) for the separate backend fixtures.
