import { ru } from "./words.ts";
export type Kind = "company" | "application" | "stage" | "contact";
export type Fields = Record<string, string>;
export type Row = {
  id: string;
  kind: Kind;
  parent?: string;
  fields: Fields;
  links: string[];
  catalog?: string;
  review?: string;
};
export type Catalogue = { id: string; name: string; details: Fields };
export type State = {
  revision: number;
  prefs: Fields;
  vocab: Record<string, string[]>;
  rows: Row[];
  catalogue: Catalogue[];
};
export type Change = {
  action: string;
  id?: string;
  kind?: string;
  parent?: string;
  fields?: Fields;
  links?: string[];
  catalog?: string;
  order?: string[];
  applications?: number;
  stages?: number;
};
export type Commit = (c: Change[], onSaved?: () => void) => Promise<boolean>;
export type Edit = {
  kind: Kind;
  row?: Row;
  parent?: Row;
  canonical?: Catalogue;
  onCreated?: (id: string) => void;
};
export type Translate = (s: string) => string;
export const translate = (lang: string) => (s: string) =>
  lang === "ru" && Object.hasOwn(ru, s) ? ru[s] : s;
export const norm = (s: string = "") => s.trim().toLowerCase();
export const interviewFormats = [
  "Video call",
  "Phone call",
  "On-site",
  "Online assessment",
  "Take-home assignment",
  "Other",
];
export function isGmailThread(value: string) {
  if (
    !/^https:\/\/mail\.google\.com\/mail\//i.test(value) ||
    /[\s\\]/.test(value)
  )
    return false;
  try {
    const url = new URL(value);
    return (
      url.pathname.startsWith("/mail/") &&
      url.pathname === value.slice(url.origin.length).split(/[?#]/, 1)[0] &&
      !url.pathname.includes("//") &&
      /^#.+\/[A-Za-z0-9_-]{8,}$/.test(url.hash)
    );
  } catch {
    return false;
  }
}
export const unique = (values: string[]) => [
  ...new Set(values.filter(Boolean)),
];
const terminals = [
  "Rejected",
  "Withdrawn by candidate",
  "Closed by employer",
  "Closed without confirmed outcome",
  "Joined",
  "Offer declined",
];
export function closedStatuses(vocab: State["vocab"]) {
  return new Set([...terminals, ...(vocab.terminal || [])]);
}
const londonTime = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/London",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
export const london = (now = new Date()) => londonTime.format(now);
export function upcoming(f: Fields, now: string) {
  return (
    ["Scheduled", "Rescheduled"].includes(f.status) &&
    !!f.date &&
    (f.time ? f.date + " " + f.time >= now : f.date >= now.slice(0, 10))
  );
}
export const tabs = [
  "All",
  "Active",
  "Upcoming interviews",
  "Waiting for feedback",
  "Planning to apply",
  "Closed",
];
export const sources = [
  "Direct application",
  "LinkedIn",
  "Recruiter",
  "Referral",
  "Recruitment agency",
  "Other",
];
export const priorities = ["High", "Medium", "Low"];
export function tree(rows: Row[]) {
  const children = new Map<string, Row[]>(),
    byId = new Map(rows.map((r) => [r.id, r]));
  for (const row of rows) {
    const key = row.parent || row.kind;
    if (!children.has(key)) children.set(key, []);
    children.get(key)!.push(row);
  }
  return { get: (key: string) => children.get(key) || [], byId };
}
export function view(state: State, p: Fields, now = london()) {
  const { get, byId } = tree(state.rows);
  const shown = (r: Row) => p.hidden === "1" || r.fields.hidden !== "true";
  const companies = get("company")
    .filter(shown)
    .sort(
      (a, b) =>
        Number(b.fields.pinned === "true") -
          Number(a.fields.pinned === "true") ||
        (p.sort === "name" ? a.fields.name.localeCompare(b.fields.name) : 0),
    );
  const terminal = closedStatuses(state.vocab);
  const closed = (r: Row) => terminal.has(r.fields.status);
  const active = (r: Row) =>
    !closed(r) &&
    !["Interested", "Planning to apply"].includes(r.fields.status);
  const apps = companies.flatMap((c) => get(c.id).filter(shown));
  const q = norm(p.query),
    quick = p.quick || "All";
  const search = (r: Row) =>
    !q ||
    [
      ...Object.values(r.fields),
      ...r.links.map((id) => byId.get(id)?.fields.name),
    ].some((v) => norm(v).includes(q));
  const dates = p.year || p.from || p.to;
  const dated = (f: Fields) =>
    !dates ||
    (!!f.date &&
      (!p.year || f.date.startsWith(p.year)) &&
      (!p.from || f.date >= p.from) &&
      (!p.to || f.date <= p.to));
  const counts = [
    apps.length,
    apps.filter(active).length,
    apps
      .filter((a) => !closed(a))
      .flatMap((a) => get(a.id))
      .filter((s) => shown(s) && upcoming(s.fields, now)).length,
    ...tabs
      .slice(3, 5)
      .map((t) => apps.filter((a) => a.fields.status === t).length),
    apps.filter(closed).length,
  ];
  const visible: Row[] = [];
  for (const c of companies) {
    if (
      (p.company && p.company !== c.fields.name) ||
      (p.industry && p.industry !== c.fields.industry)
    )
      continue;
    const group: Row[] = [];
    const companyMatch = search(c);
    for (const a of get(c.id).filter(shown)) {
      const f = a.fields;
      if (
        (quick === "Active" && !active(a)) ||
        (quick === "Closed" && !closed(a)) ||
        (quick === tabs[2] && closed(a)) ||
        (tabs.slice(3, 5).includes(quick) && f.status !== quick)
      )
        continue;
      if (
        (p.position && p.position !== f.name) ||
        [
          "priority",
          "location",
          "source",
          "department",
          "team",
          "grade",
          "referralPerson",
        ].some((k) => p[k] && p[k] !== f[k])
      )
        continue;
      if (
        p.salary &&
        ((f.currency || "GBP") !== (p.currency || "GBP") ||
          !(f.salaryMax || f.salaryMin) ||
          Number(f.salaryMax || f.salaryMin) < Number(p.salary))
      )
        continue;
      const parentMatch = companyMatch || search(a);
      const statusMatch =
        !p.status || [f.status, c.fields.status].includes(p.status);
      const stageMatch = (s: Row) =>
        shown(s) &&
        (!p.stage || p.stage === s.fields.name) &&
        (!p.interviewFormat ||
          p.interviewFormat === s.fields.interviewFormat) &&
        (quick !== tabs[2] || upcoming(s.fields, now)) &&
        (statusMatch || s.fields.status === p.status) &&
        (parentMatch || search(s)) &&
        (!dates ||
          dated(s.fields) ||
          (!p.stage && !p.interviewFormat && quick !== tabs[2] && dated(f)));
      const stages = get(a.id).filter(stageMatch);
      if (
        !stages.length &&
        (p.stage ||
          p.interviewFormat ||
          quick === tabs[2] ||
          !statusMatch ||
          !parentMatch ||
          !dated(f))
      )
        continue;
      if (quick === tabs[2])
        stages.sort((a, b) =>
          (a.fields.date + (a.fields.time || "")).localeCompare(
            b.fields.date + (b.fields.time || ""),
          ),
        );
      group.push(a, ...stages);
    }
    if (
      group.length ||
      (quick === "All" &&
        companyMatch &&
        (!p.status || c.fields.status === p.status) &&
        ![
          "year",
          "from",
          "to",
          "priority",
          "salary",
          "location",
          "source",
          "position",
          "stage",
          "interviewFormat",
          "department",
          "team",
          "grade",
          "referralPerson",
        ].some((k) => p[k]))
    )
      visible.push(c, ...group);
  }
  return { visible, active, shown, counts, get, byId };
}
