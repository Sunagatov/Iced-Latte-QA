import test from "node:test";
import assert from "node:assert/strict";
import { parse, preview, report, changes, csvCell } from "../src/csv.ts";
import { view, upcoming, london, isGmailThread } from "../src/model.ts";
const rows = [
  { id: "c", kind: "company", fields: { name: "ABC", status: "Watching" } },
  {
    id: "a",
    parent: "c",
    kind: "application",
    fields: {
      name: "QA",
      jobId: "12",
      priority: "High",
      salaryMax: "50000",
      currency: "GBP",
      status: "Applied",
      date: "2025-12-31",
    },
  },
  {
    id: "s",
    parent: "a",
    kind: "stage",
    fields: {
      name: "Interview",
      date: "2026-07-01",
      time: "12:30",
      questions: "Дизайн",
      status: "Scheduled",
    },
  },
  {
    id: "h",
    parent: "a",
    kind: "stage",
    fields: {
      name: "Private",
      hidden: "true",
      status: "Scheduled",
      date: "2027-01-01",
    },
  },
  {
    id: "b",
    parent: "c",
    kind: "application",
    fields: { name: "Second", status: "Closed by employer" },
  },
  {
    id: "t",
    parent: "b",
    kind: "stage",
    fields: { name: "Later", date: "2027-01-01", status: "Scheduled" },
  },
].map((r) => ({ ...r, links: [] }));
const state = { rows, vocab: {}, catalogue: [] };
test("application details, interview format, filtering and CSV exchange", () => {
  const records = structuredClone(rows);
  const role = {
    team: "Money Movement",
    department: "Payments",
    grade: "L5",
    referralPerson: "Remy Taylor",
    gmailThread:
      "https://mail.google.com/mail/u/?authuser=user%40example.test#all/19a23456789abcd0",
  };
  Object.assign(records[1].fields, role);
  records[2].fields.interviewFormat = "Video call";
  const data = { ...state, rows: records };
  const filters = { ...role, interviewFormat: "Video call" };
  assert.deepEqual(
    view(data, filters).visible.map((r) => r.id),
    ["c", "a", "s"],
  );
  for (const key of [
    "grade",
    "department",
    "team",
    "referralPerson",
    "interviewFormat",
  ])
    assert.equal(
      view(data, { ...filters, [key]: "Missing" }).visible.length,
      0,
    );
  const csv = report(records);
  const [header, ...body] = parse(csv);
  assert.ok(body.every((r) => r.length === header.length));
  assert.equal(body[2][header.indexOf("Interview format")], "Video call");
  const imported = preview(csv, data).rows[0];
  assert.equal(imported.error || "", "");
  for (const [k, v] of Object.entries(role))
    assert.equal(imported.fields[k], v);
});
test("only Gmail conversation URLs can be opened or imported", () => {
  assert.ok(
    isGmailThread(
      "https://mail.google.com/mail/u/0/#inbox/FMfcgzQabcdefghijkl",
    ),
  );
  for (const url of [
    "javascript:alert(1)",
    "https://mail.google.com.evil.test/mail/u/0/#inbox/1234567890",
    "https://mail.google.com/mail/u/0/#inbox",
    "https://mail.google.com/mail/../foo#all/1234567890",
  ]) {
    assert.equal(isGmailThread(url), false);
    assert.ok(
      preview("Company,Position,Gmail thread\nA,B," + url, state).rows[0].error,
    );
  }
});
test("combined filters preserve ancestors and respect currency", () => {
  const p = {
    query: "дизайн",
    priority: "High",
    year: "2026",
    stage: "Interview",
    salary: "45000",
  };
  assert.deepEqual(
    view(state, p).visible.map((r) => r.id),
    ["c", "a", "s"],
  );
  assert.equal(view(state, { ...p, currency: "USD" }).visible.length, 0);
  assert.equal(view(state, { query: "Private" }).visible.length, 0);
  assert.equal(
    view(state, { query: "Private", hidden: "1" }).visible.length,
    3,
  );
});
test("London summer, winter and date only", () => {
  assert.equal(london(new Date("2026-07-01T11:30:00Z")), "2026-07-01 12:30");
  assert.equal(london(new Date("2026-12-01T11:30:00Z")), "2026-12-01 11:30");
  assert.equal(
    upcoming({ date: "2026-07-01", status: "Scheduled" }, "2026-07-01 23:59"),
    true,
  );
});
test("upcoming excludes past, terminal and hidden rounds", () => {
  const p = { quick: "Upcoming interviews" };
  assert.deepEqual(
    view(state, p, "2026-07-01 12:29").counts,
    [2, 1, 1, 0, 0, 1],
  );
  assert.equal(view(state, p, "2026-07-01 12:31").visible.length, 0);
  assert.equal(
    view(state, { ...p, hidden: "1" }, "2026-07-01 12:31").visible.length,
    3,
  );
});
test("strict CSV quoting and headers", () => {
  assert.deepEqual(parse('\uFEFF"A","Б,В"\r\n"line\n2","a""b"'), [
    ["A", "Б,В"],
    ["line\n2", 'a"b'],
  ]);
  for (const text of [
    '"oops',
    'a"b',
    '"hello"x',
    "Company,company,position",
    "Company,",
    "Position,Company,",
  ])
    assert.throws(() => preview(text, state));
});
test("review duplicate, repeated and malformed applications", () => {
  const p = preview(
    "company,Position,Job ID,Date,Type\nABC,QA,12,,Application\nABC,QA,12,,Application\nZ,Q,,2026-02-29,Application\nZ,Q,,,Stage",
    state,
  );
  assert.equal(p.excluded, 1);
  assert.equal(p.rows[0].match.id, "a");
  assert.equal(p.rows[1].match, undefined);
  assert.equal(p.rows[2].error, "Invalid date");
  assert.equal(changes(p.rows, state).length, 0);
  p.rows[0].action = "merge";
  p.rows[1].action = "create";
  assert.deepEqual(
    changes(p.rows, state).map((c) => c.action),
    ["merge", "create"],
  );
});
test("report includes hidden rows and guards formulas", () => {
  for (const v of ["=cmd", "+cmd", " -cmd", "@x", "\t=4", "\rfoo", "\nfoo"])
    assert.equal(csvCell(v)[1], "'");
  const text = report(rows);
  assert.equal(text[0], "\uFEFF");
  assert.equal(parse(text).length, 7);
  assert.match(text, /Private/);
});
test("directory links unique employer aliases and deduplicates stage contacts", async () => {
  const { directory } = await import("../src/relationships.ts");
  const row = (id, kind, fields = {}, parent, links = []) => ({
    id,
    kind,
    fields: { name: id, ...fields },
    parent,
    links,
  });
  const state = {
    rows: [
      row("c1", "company", { aliases: "Former; Ambiguous" }),
      row("other", "company", { aliases: "Ambiguous" }),
      row("one", "contact", { company: " former " }),
      row("two", "contact", { company: "Ambiguous" }),
      row("role", "application", {}, "c1", ["one"]),
      row("step", "stage", {}, "role", ["one", "two"]),
    ],
    catalogue: [{ id: "public", name: "Shared", details: {} }],
    vocab: { terminal: ["Archived"] },
  };
  const data = directory(state);
  assert.equal(data.employers.get("one").id, "c1");
  assert.equal(data.employers.has("two"), false);
  assert.equal(data.people.get("c1").size, 2);
  assert.equal(data.jobs.get("one").length, 1);
  assert.equal(data.jobs.get("two")[0].id, "role");
  assert.equal(data.catalogue.length, 3);
  assert.ok(data.closed.has("Archived"));
});

test("end date alone excludes missing and cleared dates, including stages", () => {
  const data = structuredClone(state);
  data.rows[4].fields.date = "";
  data.rows[2].fields.date = "";
  const until = { to: "2025-12-31" };
  assert.deepEqual(
    view(data, until).visible.map((r) => r.id),
    ["c", "a", "s"],
  );
  assert.deepEqual(view(data, { ...until, stage: "Interview" }).visible, []);
  assert.deepEqual(view(data, { to: "2025-12-30" }).visible, []);
});

test("CSV uses the same unambiguous employer names as Contacts", () => {
  const data = structuredClone(state);
  data.rows[0].fields.aliases = "Former; Both | Other";
  data.rows.push({
    id: "other",
    kind: "company",
    fields: { name: "Other", aliases: "Both" },
    links: [],
  });
  const { rows } = preview(
    "Company,Position,Job ID\nformer,QA,12\nABC,QA,12\nFORMER,Designer,25\nBoth,Role,\nOther,Role,",
    data,
  );
  assert.equal(rows[0].match.id, "a");
  assert.equal(rows[1].match, undefined);
  assert.equal(rows[1].action, "skip");
  assert.ok(rows[3].error);
  rows[0].action = "merge";
  assert.deepEqual(
    changes(rows, data).map((c) => [c.action, c.parent]),
    [
      ["merge", "c"],
      ["create", "c"],
      ["create", "other"],
    ],
  );
});

test("preview flags invalid fields before a batch is sent", () => {
  const { rows } = preview(
    "Company,Position,Notes\nA,Role," + "n".repeat(100001) + "\nA,Other,Valid",
    state,
  );
  assert.ok(rows[0].error);
  assert.equal(changes(rows, state).length, 2);
  assert.equal(
    isGmailThread("https://mail.google.com/mail/u/../#all/1234567890"),
    false,
  );
});

test("two CSV records cannot merge into a single role with a blank job ID", () => {
  const data = structuredClone(state);
  delete data.rows[1].fields.jobId;
  const { rows } = preview(
    "Company,Position,Job ID\nABC,QA,45\nABC,QA,46",
    data,
  );
  assert.equal(rows[0].match.id, "a");
  assert.equal(rows[1].action, "skip");
  assert.equal(rows[1].match, undefined);
});
