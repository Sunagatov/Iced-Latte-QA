import {
  tree,
  isGmailThread,
  norm,
  priorities,
  type Fields,
  type State,
  type Change,
  type Row,
} from "./model.ts";
import { companyIndex } from "./relationships.ts";
import { appStatuses } from "./words.ts";
export function parse(text: string) {
  const rows: string[][] = [];
  let row: string[] = [],
    cell = "",
    quoted = false,
    closed = false;
  text = text.replace(/^\uFEFF/, "");
  function push() {
    row.push(cell);
    cell = "";
    closed = false;
  }
  function end() {
    push();
    if (row.some((s) => s.trim())) rows.push(row);
    row = [];
  }
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') {
        cell += '"';
        i++;
      } else {
        quoted = false;
        closed = true;
      }
      continue;
    }
    if (c === ",") push();
    else if (c === "\r" || c === "\n") {
      end();
      if (c === "\r" && text[i + 1] === "\n") i++;
    } else if (closed || (c === '"' && cell))
      throw new Error("Malformed CSV quotes");
    else if (c === '"') quoted = true;
    else cell += c;
  }
  if (quoted) throw new Error("Malformed CSV quotes");
  end();
  return rows;
}
export type Candidate = {
  line: number;
  company: string;
  alias?: string;
  fields: Fields;
  duplicate: boolean;
  match?: Row;
  action: "skip" | "create" | "merge";
  error?: string;
};
function validateRow(
  company: string,
  f: Fields,
  state: State,
  widthOK: boolean,
) {
  const date = new Date(f.date + "T00:00:00Z");

  if (!widthOK) return "Column count";
  if (Object.values(f).some((value) => value.length > 100000))
    return "Field exceeds 100,000 characters";
  if (!company || !f.name || company.length > 250 || f.name.length > 250)
    return "Check company and position";
  if (
    f.status &&
    ![...appStatuses, ...(state.vocab.statuses || [])].includes(f.status)
  )
    return "Invalid status";
  if (f.priority && !priorities.includes(f.priority)) return "Invalid priority";
  if (f.gmailThread && !isGmailThread(f.gmailThread))
    return "Paste a Gmail conversation link.";
  if (
    f.date &&
    (!Number.isFinite(+date) ||
      date.toISOString().slice(0, 10) !== f.date ||
      f.date.startsWith("0000"))
  )
    return "Invalid date";
  return "";
}
export function preview(text: string, state: State) {
  const [headers, ...lines] = parse(text);
  const keys = headers?.map(norm) || [];
  if (
    !keys.includes("company") ||
    !keys.includes("position") ||
    keys.some((k) => !k) ||
    new Set(keys).size !== keys.length
  )
    throw new Error("Check CSV headers");
  const { get } = tree(state.rows),
    companies = companyIndex(get("company")),
    claimed = new Set<string>(),
    rows: Candidate[] = [],
    seen = new Map<string, Fields[]>();
  let excluded = 0;
  for (const cells of lines) {
    const val = (key: string) => cells[keys.indexOf(key)]?.trim() || "";
    if (keys.includes("type") && norm(val("type")) !== "application") {
      excluded++;
      continue;
    }
    const source = val("company"),
      target = companies.get(norm(source)),
      company = target?.fields.name || source,
      key = norm(company),
      f = {
        name: val("position"),
        status: val("status"),
        priority: val("priority"),
        date: val("date"),
        jobId: val("job id"),
        department: val("department"),
        team: val("team"),
        grade: val("grade"),
        referralPerson: val("referral person"),
        gmailThread: val("gmail thread"),
        notes: cells[keys.indexOf("notes")] || "",
      };
    const error =
      target === null
        ? "Ambiguous company. Use its current name."
        : validateRow(company, f, state, cells.length === keys.length);
    const equal = (a: Fields) =>
      a.jobId && f.jobId
        ? norm(a.jobId) === norm(f.jobId)
        : norm(a.name) === norm(f.name);
    const matches = target ? get(target.id).filter((r) => equal(r.fields)) : [];
    const prior = seen.get(key) || [],
      repeated = prior.some(equal);
    const duplicate = matches.length > 0 || repeated;
    const match =
      !error && !repeated && matches.length === 1 && !claimed.has(matches[0].id)
        ? matches[0]
        : undefined;
    if (match) claimed.add(match.id);
    rows.push({
      line: rows.length + excluded + 2,
      company,
      alias: norm(source) !== key ? source : undefined,
      fields: f,
      duplicate,
      match,
      action: duplicate || error ? "skip" : "create",
      error,
    });
    if (!error) {
      prior.push(f);
      seen.set(key, prior);
    }
  }
  return { rows, excluded };
}
export function changes(rows: Candidate[], state: State) {
  const parents = new Map(
    tree(state.rows)
      .get("company")
      .map((r) => [norm(r.fields.name), r.id]),
  );
  const commands: Change[] = [];
  for (const r of rows) {
    if (r.error || r.action === "skip" || (r.action === "merge" && !r.match))
      continue;
    const key = norm(r.company);
    if (!parents.has(key)) {
      const id = crypto.randomUUID(),
        canonical = state.catalogue.find((c) => norm(c.name) === key);
      commands.push({
        action: "create",
        kind: "company",
        id,
        catalog: canonical?.id,
        fields: { name: canonical?.name || r.company, status: "Watching" },
      });
      parents.set(key, id);
    }
    const parent = parents.get(key)!;
    if (r.action === "merge" && r.match)
      commands.push({
        action: "merge",
        id: r.match.id,
        parent,
        fields: r.fields,
      });
    else
      commands.push({
        action: "create",
        kind: "application",
        id: crypto.randomUUID(),
        parent,
        fields: {
          ...r.fields,
          status: r.fields.status || "Interested",
          priority: r.fields.priority || "Medium",
        },
      });
  }
  return commands;
}
export function csvCell(value = "") {
  const safe = /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(value) ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}
export function report(rows: Row[]) {
  const out = [
    [
      "Type",
      "Company",
      "Position",
      "Stage",
      "Status",
      "Date",
      "Time",
      "Result",
      "Priority",
      "Job ID",
      "Notes",
      "Department",
      "Team",
      "Grade",
      "Referral person",
      "Gmail thread",
      "Interview format",
    ],
  ];
  const { get } = tree(rows);
  for (const { id, fields: c } of get("company")) {
    out.push([
      "Company",
      c.name,
      "",
      "",
      c.status,
      "",
      "",
      "",
      "",
      "",
      c.notes,
      "",
      "",
      "",
      "",
      "",
      "",
    ]);
    for (const a of get(id)) {
      const f = a.fields;
      out.push([
        "Application",
        c.name,
        f.name,
        "",
        f.status,
        f.date,
        "",
        "",
        f.priority,
        f.jobId,
        f.notes,
        f.department,
        f.team,
        f.grade,
        f.referralPerson,
        f.gmailThread,
        "",
      ]);
      for (const { fields: s } of get(a.id))
        out.push([
          "Stage",
          c.name,
          f.name,
          s.name,
          s.status,
          s.date,
          s.time,
          s.result,
          "",
          f.jobId,
          s.notes,
          "",
          "",
          "",
          "",
          "",
          s.interviewFormat,
        ]);
    }
  }
  return "\uFEFF" + out.map((row) => row.map(csvCell).join(",")).join("\r\n");
}
