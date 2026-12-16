import { norm, closedStatuses, tree, type Row, type State } from "./model.ts";

export type Section = "contacts" | "catalogue";
// Exact names win. A null entry marks an alias shared by several employers.
export function companyIndex(companies: Row[]) {
  const index = new Map<string, Row | null>();
  for (const company of companies) {
    for (const alias of (company.fields.aliases || "")
      .split(/[;\n|]/)
      .map(norm)
      .filter(Boolean)) {
      const prior = index.get(alias);
      index.set(
        alias,
        prior === undefined || prior === company ? company : null,
      );
    }
  }
  for (const company of companies)
    index.set(norm(company.fields.name), company);
  return index;
}

export function directory(state: State) {
  const { get, byId } = tree(state.rows);
  const companies = get("company"),
    contacts = get("contact");
  const used = new Set(companies.map((r) => r.catalog));
  const shared = new Map(
    state.catalogue.filter((c) => !used.has(c.id)).map((c) => [c.id, c]),
  );
  const catalogue: Row[] = [
    ...companies,
    ...Array.from(shared.values(), (c) => ({
      id: c.id,
      kind: "company" as const,
      fields: { ...c.details, name: c.name },
      catalog: c.id,
      links: [],
    })),
  ];
  const names = companyIndex(companies);
  const employers = new Map<string, Row>();
  const people = new Map<string, Set<Row>>();
  const jobs = new Map<string, Row[]>();
  for (const company of companies) people.set(company.id, new Set());
  for (const person of contacts) {
    const name = norm(person.fields.company);
    const employer = names.get(name);
    if (employer) {
      employers.set(person.id, employer);
      people.get(employer.id)!.add(person);
    }
  }
  for (const company of companies) {
    const applications = get(company.id);
    jobs.set(company.id, applications);
    for (const job of applications) {
      // An interviewer may be attached to multiple stages of one application.
      const ids = new Set([
        ...job.links,
        ...get(job.id).flatMap((stage) => stage.links),
      ]);
      for (const id of ids) {
        const person = byId.get(id);
        if (person?.kind !== "contact") continue;
        people.get(company.id)!.add(person);
        if (!jobs.has(id)) jobs.set(id, []);
        jobs.get(id)!.push(job);
      }
    }
  }
  const closed = closedStatuses(state.vocab);
  return {
    contacts,
    catalogue,
    shared,
    employers,
    people,
    jobs,
    byId,
    get,
    closed,
  };
}
export type DirectoryData = ReturnType<typeof directory>;
