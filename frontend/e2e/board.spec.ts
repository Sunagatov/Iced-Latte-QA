import { test, expect, type Page, type BrowserContext } from "@playwright/test";
const unique = () => crypto.randomUUID().slice(0, 8);
const owner = "board@example.test";
async function signIn(p: Page) {
  await p.goto("/");
  await p.locator("[name=email]").fill(owner);
  await p.locator("[name=password]").fill(process.env.TEST_PASSWORD!);
  await p.getByRole("button", { name: "Sign in" }).click();
  await expect(p.locator("#rows")).toBeVisible();
}

// Keep one disposable owner session in memory per worker so quick UI tests
// stay below the sign-in limit. Each test still opens a fresh browser context.
let workspaceCookies:
  Awaited<ReturnType<BrowserContext["cookies"]>> | undefined;
async function openWorkspace(p: Page) {
  if (!workspaceCookies) {
    await signIn(p);
    workspaceCookies = await p.context().cookies();
    return;
  }
  await p.context().addCookies(workspaceCookies);
  await p.goto("/");
  await expect(p.locator("#rows")).toBeVisible();
}

async function idle(p: Page) {
  await p.waitForTimeout(500);
  await p.waitForLoadState("networkidle");
}
async function add(p: Page, name: string) {
  await p.locator("#search").fill("");
  await p.locator(".add-company").click();
  await p.locator("#f-name").fill(name);
  await p.getByRole("button", { name: "Create" }).click();
  await expect(p.locator("#drawer")).toHaveCount(0);
}
async function action(p: Page, name: string) {
  await p.locator("#menu").getByRole("menuitem", { name, exact: true }).click();
}
test("authentication, CSRF and logout", async ({ page: p }) => {
  expect((await p.request.get("/api/board")).status()).toBe(401);
  await p.goto("/");
  await p.locator("[name=email]").fill("other@example.test");
  await p.locator("[name=password]").fill("invalid");
  await p.locator("form button").click();
  await expect(p.getByRole("alert")).toBeVisible();
  await signIn(p);
  expect((await p.request.post("/api/board", { data: {} })).status()).toBe(403);
  const res = await p.request.get("/api/board");
  expect(res.headers()["cache-control"]).toContain("no-store");
  await p.locator("#nav button").last().click();
  await p.getByText("Sign out", { exact: true }).click();
  await p
    .locator("dialog")
    .getByRole("button", { name: "Sign out", exact: true })
    .click();
  await expect(p.locator("[name=password]")).toBeVisible();
  expect((await p.request.get("/api/board")).status()).toBe(401);
});
test("hierarchy, keyboard, save on close, duplicate, drag, filters, deletion counts", async ({
  page: p,
}) => {
  await openWorkspace(p);
  const name = "Example " + unique();
  await add(p, name);
  const company = p.locator(".row.company").filter({ hasText: name });
  await expect(company).toHaveAttribute("data-tone", "purple");
  await company.locator(".record-name").click();
  await p.locator("#f-status").selectOption("Cooldown");
  await p.keyboard.press("Escape");
  await expect(company).toHaveAttribute("data-tone", "orange");
  await expect(company.locator(".badge")).toHaveText("Cooldown");
  await company.focus();
  await p.keyboard.press("Shift+F10");
  await expect(p.locator("#menu button").first()).toBeFocused();
  await p.keyboard.press("Escape");
  await expect(company).toBeFocused();
  await company.click({ button: "right" });
  await action(p, "Add application");
  await p.locator("#f-name").fill(name + " engineer");
  const details = {
    department: "Engineering",
    team: "Quality Systems",
    grade: "L5",
    referralPerson: "Remy Taylor",
    gmailThread: "https://mail.google.com/mail/u/0/#inbox/FMfcgzQabcdefghijkl",
  };
  for (const [key, value] of Object.entries(details))
    await p.locator("#f-" + key).fill(value);
  await p.locator("#f-status").selectOption("In progress");
  await p.getByText("Create", { exact: true }).click();
  const role = p.locator(".row.application").filter({ hasText: name });
  await expect(role).toHaveAttribute("data-tone", "blue");
  await expect(role.locator(".badge")).toHaveText("In progress");
  await p.mouse.move(0, 0);
  await expect
    .poll(async () => {
      const colors = await Promise.all(
        [company, role].map((row) =>
          row.evaluate((el) => getComputedStyle(el).backgroundColor),
        ),
      );
      return new Set(colors).size;
    })
    .toBe(2);
  await role.locator(".row-actions button").click();
  await action(p, "Add stage");
  await p.locator("#f-name").fill("Live coding " + name);
  await p.locator("#f-status").selectOption("Scheduled");
  await p.getByText("Create", { exact: true }).click();
  await expect(p.locator(".editor-error")).not.toBeEmpty();
  await p.locator("#f-date").fill("2030-05-01");
  await p.locator("#f-time").fill("14:30");
  await p.locator("#f-duration").fill("45");
  await p.locator("#f-interviewFormat").selectOption("Video call");
  await p.getByText("Create", { exact: true }).click();
  const stages = p.locator(".row.stage").filter({ hasText: name });
  await expect(stages.first()).not.toHaveAttribute("data-tone");
  await expect(stages.first()).toContainText("14:30");
  await stages.first().click();
  await p.locator("#f-questions").fill("опрос " + name);
  await p.keyboard.press("Escape");
  await expect(p.locator("#drawer")).toHaveCount(0);
  await stages.first().locator(".row-actions button").click();
  await action(p, "Duplicate stage");
  await expect(stages).toHaveCount(2);
  await stages.last().evaluate((el) => el.scrollIntoView({ block: "center" }));
  await expect(stages.first()).toBeInViewport();
  await expect(stages.last()).toBeInViewport();
  const first = await stages.first().getAttribute("data-record-id");
  await stages.first().dragTo(stages.last());
  await expect(stages.last()).toHaveAttribute("data-record-id", first!);
  await p.locator("#search").fill("опрос " + name);
  await expect(stages).toHaveCount(2);
  await company.locator(".cell-status").click();
  await expect(stages).toHaveCount(0);
  await idle(p);
  await p.reload();
  await expect(company).toBeVisible();
  await expect(stages).toHaveCount(0);
  await company.press("Enter");
  await expect(stages).toHaveCount(2);
  await role.locator(".record-name").click();
  for (const [key, value] of Object.entries(details))
    await expect(p.locator("#f-" + key)).toHaveValue(value);
  await expect(p.getByRole("link", { name: "Open in Gmail" })).toHaveAttribute(
    "href",
    details.gmailThread,
  );
  await p.keyboard.press("Escape");
  await stages.first().click();
  await expect(p.locator("#f-interviewFormat")).toHaveValue("Video call");
  await p.keyboard.press("Escape");
  await p.locator("#search").fill("");
  await company.locator(".row-actions button").click();
  await action(p, "Delete");
  await expect(p.locator("dialog")).toContainText(
    "Private applications: 1 · Stages: 2",
  );
  await expect(p.locator("dialog button").first()).toBeFocused();
  await p.keyboard.press("Escape");
  await expect(company).toBeVisible();
  await company.locator(".row-actions button").click();
  await action(p, "Delete");
  await p.locator("dialog").getByText("Delete", { exact: true }).click();
  await expect(company).toHaveCount(0);
});
test("debounce, recover lost response, invalid input and competing session", async ({
  page: p,
  browser,
}) => {
  await openWorkspace(p);
  const name = "Retry " + unique();
  await add(p, name);
  const row = p.locator(".company").filter({ hasText: name });
  await row.locator(".record-name").click();
  await p.locator("#f-website").fill("bad");
  await expect(p.locator(".editor-error")).not.toBeEmpty();
  let writes = 0;
  await p.route("**/api/board", async (route) => {
    if (route.request().method() === "POST" && ++writes === 1) {
      await route.fetch();
      await route.abort();
    } else await route.continue();
  });
  await p.locator("#f-website").fill("https://example.test");
  await p.locator("#f-industry").fill("Finance");
  await expect(p.getByRole("alert")).toContainText("Save failed");
  await p.getByText("Retry", { exact: true }).click();
  await expect(row).toContainText("Finance");
  expect(writes).toBe(2);
  await p.keyboard.press("Escape");
  await expect(p.locator("#drawer")).toHaveCount(0);
  const other = await browser.newPage({ baseURL: "http://127.0.0.1:18084" });
  await signIn(other);
  await other.locator(".record-name").filter({ hasText: name }).click();
  await expect(other.locator("#f-website")).toHaveValue("https://example.test");
  await other.locator("#f-industry").fill("Health");
  await expect(
    other.locator(".company").filter({ hasText: name }),
  ).toContainText("Health");
  await row.locator(".record-name").click();
  await p.locator("#f-industry").fill("Stale");
  await expect(p.getByRole("alert")).toContainText("Another session");
  await expect(p.locator("#f-industry")).toHaveValue("Stale");
  await other.close();
});
test("review, import and report", async ({ page: p }) => {
  await openWorkspace(p);
  await p.locator("#nav button").last().click();
  await p.getByText("Import CSV", { exact: true }).click();
  const name = "Import " + unique();
  await p.locator("#csvFile").setInputFiles({
    name: "test.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "Company,Position,Notes\n" +
        name +
        ",Engineer,=1+2\n" +
        name +
        ",Engineer,Again",
    ),
  });
  await expect(p.locator(".preview")).toHaveCount(2);
  await expect(p.locator(".preview select").last()).toHaveValue("skip");
  p.once("dialog", (d) => d.accept());
  await p.getByText("Confirm import", { exact: true }).click();
  await expect(p.locator("#drawerBody")).toContainText("Created 1");
  await p.keyboard.press("Escape");
  await p.getByText("Export CSV", { exact: true }).click();
  const download = p.waitForEvent("download");
  await p.getByText("Download CSV").click();
  const stream = await (await download).createReadStream();
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  expect(Buffer.concat(chunks).toString()).toContain("'=1+2");
});
test("touch navigation, persistent dark theme and Russian", async ({
  browser,
}) => {
  const p = await browser.newPage({
    viewport: { width: 320, height: 810 },
    hasTouch: true,
    baseURL: "http://127.0.0.1:18084",
  });
  await openWorkspace(p);
  await p.locator("#burger").tap();
  if (
    !(await p.locator("body").evaluate((el) => el.classList.contains("dark")))
  )
    await p.locator("#theme").tap();
  await p.locator("#nav button").last().tap();
  await p.locator("#lang").selectOption("ru");
  await idle(p);
  await p.reload();
  await expect(p.locator("body")).toHaveClass(/dark/);
  await expect(p.getByRole("tree", { name: "Собеседования" })).toBeVisible();
  await expect(p.locator(".top .brand")).toHaveText("intervia.");
  await expect(p.locator(".top h1")).toHaveCount(0);
  await expect(p.locator("#burger")).toHaveAttribute("aria-expanded", "false");
  const home = await p.locator(".top .brand").boundingBox();
  const menu = await p.locator("#burger").boundingBox();
  expect(home!.x).toBeLessThan(24);
  expect(menu!.x + menu!.width).toBeGreaterThan(296);
  await p.locator("#burger").tap();
  await expect(p.locator("#burger")).toHaveAttribute("aria-expanded", "true");
  await p.locator("#nav button").nth(1).tap();
  await expect(p.locator(".pageheading h1")).toContainText("Компании");
  await p.locator(".top .brand").tap();
  await expect(p.locator("#rows")).toBeVisible();
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBe(true);
  await p.locator("#burger").tap();
  await p.locator("#theme").tap();
  await p.locator("#nav button").last().tap();
  await p.locator("#lang").selectOption("en");
  await idle(p);
  await p.close();
});
test("private company profiles preserve aliases, use local logos and fall back safely", async ({
  page: p,
}) => {
  const key = "b".repeat(64);
  const path = "/api/logos/" + key;
  expect((await p.request.get(path)).status()).toBe(401);
  await openWorkspace(p);
  expect((await p.request.get(path)).status()).toBe(404);
  const name = "Company " + unique();
  await add(p, name);
  const row = p.locator(".row.company").filter({ hasText: name });
  const id = await row.getAttribute("data-record-id");
  const session = await (await p.request.get("/api/session")).json();
  const board = await (await p.request.get("/api/board")).json();
  const alias = "Former " + unique();
  const update = await p.request.post("/api/board", {
    headers: { "X-CSRF-TOKEN": session.csrf },
    data: {
      request: crypto.randomUUID(),
      revision: board.revision,
      commands: [
        {
          action: "profile",
          id,
          fields: {
            aliases: alias,
            logoKey: key,
            website: "https://example.org/",
            careers: "https://example.org/jobs",
          },
        },
      ],
    },
  });
  expect(update.status()).toBe(200);
  await p.reload();
  await p.locator("#search").fill(alias);
  await expect(row.locator(".logo")).toHaveText("CO");
  await row.locator(".row-actions button").click();
  await action(p, "Open details");
  await expect(p.locator("#drawer .company-links a")).toHaveCount(2);
  await expect(p.locator("#drawer .company-links a").last()).toHaveAttribute(
    "href",
    "https://example.org/jobs",
  );
  await expect(p.locator("#drawer .company-links a").first()).toHaveAttribute(
    "rel",
    "noopener noreferrer",
  );
  await expect(p.locator("#f-aliases")).toHaveValue(alias);
});

test("Owner Google sign-in appears only when configured", async ({
  page,
}) => {
  await page.goto("/");
  const google = page.getByRole("link", { name: "Continue with Google" });
  await expect(page.locator("[name=password]")).toBeVisible();
  await expect(google).toHaveCount(0);
  await page.route("**/api/session", async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      json: { ...(await response.json()), google: true },
    });
  });
  await page.setViewportSize({ width: 320, height: 660 });
  await page.goto("/?denied");
  await expect(
    page.getByRole("heading", { name: "Sign in" }),
  ).toBeVisible();
  await expect(google).toHaveAttribute("href", "/oauth2/authorization/google");
  await expect(google).toBeVisible();
  await expect(google.locator("svg")).toHaveCSS("stroke", "none");
  for (const input of await page.locator(".auth input").all()) {
    expect(
      await input.evaluate((el) => getComputedStyle(el).borderColor),
    ).toEqual(
      await page
        .locator(".auth .pagecard")
        .evaluate((el) => getComputedStyle(el).borderColor),
    );
  }
  await expect(page.getByText(/Only the owner/)).toBeVisible();
  await expect(page.getByRole("alert")).toHaveText(
    "Google sign-in failed. Please try again.",
  );
  await expect(page.locator("[name=password]")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});
test("search, linked profiles, review, preferences and mobile back", async ({
  page: p,
}) => {
  await openWorkspace(p);
  const company = "Studio " + unique(),
    contact = "Rey " + unique(),
    job = "Engineer " + unique();
  await add(p, company);
  await p.locator("#nav button").nth(2).click();
  const button = (name: string) => p.getByRole("button", { name, exact: true });
  await button("New contact").click();
  await p.locator("#f-name").fill(contact);
  await p.locator("#f-company").fill(company);
  await p.locator("#f-email").fill("rey@example.test");
  await button("Create").click();
  const heading = p.locator(".profile h2");
  await expect(heading).toHaveText(contact);
  await p.locator("button.property").click();
  await expect(heading).toHaveText(company);
  await expect(p.locator(".person")).toContainText(contact);
  await p.locator(".review").click();
  const row = p.locator(".decision").filter({ hasText: company });
  await row.getByText(/approve/i).click();
  await row.getByText("Undo").click();
  await expect(p.locator("dialog footer .primary")).toBeDisabled();
  await row.getByText(/approve/i).click();
  await p.locator("dialog footer .primary").click();
  await expect(p.locator("dialog")).toHaveCount(0);
  await button("Filter").click();
  await button("Approved").click();
  await p.locator(".query input").fill(company);
  await expect(p.locator(".entry")).toHaveCount(1);
  await p.locator(".brand").click();
  await p
    .locator(".row.company")
    .filter({ hasText: company })
    .locator(".row-actions button")
    .click();
  await action(p, "Add application");
  await p.locator("#f-name").fill(job);
  await p.locator("#links").selectOption({ label: contact + " · " + company });
  await button("Create").click();
  await expect(p.locator("#drawer")).toHaveCount(0);
  await p.locator("#nav button").nth(2).click();
  await p.keyboard.press("/");
  await p.keyboard.type(contact);
  await expect(p.locator(".job")).toContainText(job);
  await p.locator(".job").click();
  await expect(p.locator("#f-name")).toHaveValue(job);
  await p.keyboard.press("Escape");
  await p.setViewportSize({ width: 390, height: 844 });
  await p.locator("#burger").click();
  await p.locator("#nav button").nth(2).click();
  await p.locator(".query input").fill(contact);
  await p.locator(".entry").click();
  await p.locator("button.property").click();
  await expect(heading).toHaveText(company);
  await button("Back").click();
  await expect(heading).toHaveText(contact);
  await button("Back").click();
  await expect(p.locator(".query input")).toHaveValue(contact);
  await expect(p.locator(".entry")).toBeFocused();
  await p.locator("#burger").click();
  await p.locator("#nav button").last().click();
  await button("Dark").click();
  await expect(p.locator("body")).toHaveClass(/dark/);
  await button("System").click();
  await button("Application statuses").click();
  const status = "Archived " + unique();
  await p.locator("dialog [name=name]").fill(status);
  await p.locator("dialog [name=closed]").check();
  await button("Add").click();
  await expect(p.locator(".options")).toContainText(status);
  await p.keyboard.press("Escape");
  await idle(p);
  const board = await (await p.request.get("/api/board")).json();
  expect(board.prefs.theme).toBe("system");
  expect(board.vocab.terminal).toContain(status);
  expect(
    board.catalogue.find((c: { name: string }) => c.name === company)?.details,
  ).toEqual({});
});

test("all sections share a fixed brand and keep navigation available at every width", async ({
  page: p,
}) => {
  // An older account may still have the desktop sidebar saved as collapsed.
  await p.route("**/api/board", async (route) => {
    const response = await route.fetch();
    const board = await response.json();
    await route.fulfill({
      response,
      json: { ...board, prefs: { ...board.prefs, folded: "1" } },
    });
  });
  await openWorkspace(p);
  await p.evaluate(async () => {
    await document.fonts.ready;
  });
  const menu = p.locator("#burger");
  const sidebar = p.locator("#sidebar");
  const header = () =>
    p.locator(".top .brandmark, .top strong, #burger").evaluateAll((elements) =>
      elements.map((el) => {
        const { x, y, width, height } = el.getBoundingClientRect();
        const { fontSize, fontWeight, color } = getComputedStyle(el);
        return { x, y, width, height, fontSize, fontWeight, color };
      }),
    );
  for (const width of [1440, 1920, 901, 900, 390, 320]) {
    await p.setViewportSize({ width, height: 844 });
    const compact = width <= 900;
    await expect(menu).toHaveCount(compact ? 1 : 0);
    await expect(sidebar).toBeVisible({ visible: !compact });
    await p.locator(".top .brand").click();
    await expect(p.locator("#rows")).toBeVisible();
    const baseline = await header();
    expect(baseline).toHaveLength(compact ? 3 : 2);
    expect(baseline[0].x).toBeLessThanOrEqual(24);
    if (compact)
      expect(baseline[2].x + baseline[2].width).toBeGreaterThan(width - 24);
    for (const index of [1, 2, 3, 0]) {
      if (compact) await menu.click();
      const link = p.locator("#nav button").nth(index);
      await link.click();
      await expect(link).toHaveAttribute("aria-current", "page");
      await expect(sidebar).toBeVisible({ visible: !compact });
      expect(await header()).toEqual(baseline);
    }
  }
  await menu.click();
  await p.setViewportSize({ width: 1280, height: 800 });
  await expect(menu).toHaveCount(0);
  await expect(sidebar).toBeVisible();
  await expect(p.locator("main")).not.toHaveAttribute("inert");
});

test("one review saves mixed decisions once and can retry inside the modal", async ({
  page: p,
}) => {
  await openWorkspace(p);
  const first = "Publish " + unique(),
    second = "Keep private " + unique();
  await add(p, first);
  await add(p, second);
  await p.locator("#nav button").nth(1).click();
  await p.locator(".review").click();
  const decisions = p.locator(".decision");
  await decisions
    .filter({ hasText: first })
    .getByText(/approve/i)
    .click();
  await decisions
    .filter({ hasText: second })
    .getByText(/reject/i)
    .click();
  const before = await (await p.request.get("/api/board")).json();
  const sent: string[] = [];
  await p.route("**/api/board", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    sent.push(route.request().postData()!);
    if (sent.length === 1) {
      await route.fetch();
      return route.abort();
    }
    return route.continue();
  });
  await p.locator("dialog footer .primary").click();
  await p
    .getByRole("dialog")
    .getByRole("button", { name: "Retry", exact: true })
    .click({ timeout: 6000 });
  await expect(p.locator("dialog")).toHaveCount(0);
  expect(sent).toHaveLength(2);
  expect(sent[0]).toBe(sent[1]);
  const after = await (await p.request.get("/api/board")).json();
  expect(after.revision).toBe(before.revision + 1);
  expect(after.catalogue.map((c: { name: string }) => c.name)).toContain(first);
  expect(after.catalogue.map((c: { name: string }) => c.name)).not.toContain(
    second,
  );
});
