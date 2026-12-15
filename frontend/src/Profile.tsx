import { useState, useRef, useLayoutEffect } from "react";
import {
  Mail,
  Copy,
  Check,
  ChevronLeft,
  ChevronRight,
  ArrowUpRight,
  BriefcaseBusiness,
  CalendarDays,
  Pencil,
  Plus,
} from "lucide-react";
import { type Row, type Edit } from "./model";
import { Logo, useT } from "./ui";
import { tone } from "./words";
import { type DirectoryData } from "./relationships";
import { LibraryDialog } from "./LibraryDialog";

const colors = [
  ["#d7e9ff", "#1759cb"],
  ["#ffe1d3", "#bd3909"],
  ["#c9f3e4", "#02745b"],
  ["#ffdaed", "#be1461"],
  ["#c4f1ec", "#036e69"],
  ["#e4d8ff", "#6125bc"],
  ["#ffebcc", "#ac5700"],
];

export function Avatar({ row, lead = false }: { row: Row; lead?: boolean }) {
  if (row.kind === "company") return <Logo row={row} directory />;
  const [background, color] =
    colors[
      Array.from(row.id).reduce((sum, c) => sum + c.charCodeAt(0), 0) %
        colors.length
    ];
  return (
    <span
      aria-hidden="true"
      className={"face" + (lead ? " lead" : "")}
      style={lead ? undefined : { background, color }}
    >
      {row.fields.name
        .split(/\s+/)
        .slice(0, 2)
        .map((word) => Array.from(word)[0])
        .join("")
        .toUpperCase()}
    </span>
  );
}

function EmailActions({ email }: { email: string }) {
  const t = useT(),
    [copied, setCopied] = useState(false),
    [manual, setManual] = useState(false);
  const timer = useRef<number>(0);
  useLayoutEffect(() => () => clearTimeout(timer.current), []);
  async function copy() {
    try {
      await navigator.clipboard.writeText(email);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setManual(true);
    }
  }
  return (
    <>
      <a
        className="lib-btn lilac"
        href={"mailto:" + encodeURIComponent(email).replaceAll("%40", "@")}
      >
        <Mail />
        {t("Email")}
      </a>
      <button className="lib-btn lilac" onClick={copy} aria-live="polite">
        {copied ? <Check /> : <Copy />}
        {t(copied ? "Email copied" : "Copy email")}
      </button>
      {manual && (
        <LibraryDialog title="Copy email" close={() => setManual(false)}>
          <input
            type="text"
            aria-label={t("Email")}
            readOnly
            value={email}
            onFocus={(e) => e.target.select()}
          />
        </LibraryDialog>
      )}
    </>
  );
}

export function Profile({
  item,
  data,
  back,
  jump,
  edit,
  opened,
}: {
  item: Row;
  data: DirectoryData;
  back: () => void;
  jump: (r: Row) => void;
  edit: (e: Edit) => void;
  opened: boolean;
}) {
  const t = useT(),
    company = item.kind === "company",
    f = item.fields;
  const canonical = data.shared.get(item.id);
  const firm = data.employers.get(item.id);
  const companyName = firm?.fields.name || f.company;
  const jobs = data.jobs.get(item.id) || [];
  const stages = jobs.flatMap((job) =>
    data
      .get(job.id)
      .filter((stage) => company || stage.links.includes(item.id)),
  );
  const contacts = Array.from(data.people.get(item.id) || []);
  const returnButton = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (opened && matchMedia("(max-width:760px)").matches) {
      window.scrollTo(0, 0);
      returnButton.current?.focus({ preventScroll: true });
    }
  }, [opened]);
  const links = company
    ? [
        ["Website", f.website],
        ["Careers", f.careers],
      ]
    : [["LinkedIn", f.linkedin]];
  const external = links.filter(([, url]) => url && /^https?:\/\//i.test(url));
  const email = !company && f.email;
  const extra = [
    ["Telephone", f.phone],
    ["Telegram", f.telegram],
  ];
  return (
    <article
      className={company ? "profile org" : "profile"}
      aria-label={f.name}
    >
      <div className="vista" aria-hidden="true" />
      <div className="toolrow">
        <button
          className="lib-btn glass back"
          ref={returnButton}
          onClick={back}
        >
          <ChevronLeft />
          {t("Back")}
        </button>
        {canonical ? (
          <button
            className="lib-btn glass"
            onClick={() => edit({ kind: "company", canonical })}
          >
            <Plus />
            {t("Add to board")}
          </button>
        ) : (
          <button
            className="lib-btn glass"
            onClick={() => edit({ kind: item.kind, row: item })}
          >
            <Pencil />
            {t("Edit")}
          </button>
        )}
      </div>
      <div className="bio">
        <Avatar row={item} lead />
        <h2>{f.name}</h2>
        <div className="subtitle">
          {company
            ? t(f.industry || (canonical ? "Company catalogue" : "Other"))
            : [f.position, companyName].filter(Boolean).join(t(" at "))}
        </div>
        {(email || external.length > 0) && (
          <div className="quick-actions">
            {email && <EmailActions email={email} key={email} />}
            {external.map(([key, url]) => (
              <a
                className="lib-btn lilac"
                href={url}
                key={key}
                target="_blank"
                rel="noopener noreferrer"
                referrerPolicy="no-referrer"
              >
                <ArrowUpRight />
                {t(key)}
              </a>
            ))}
          </div>
        )}
      </div>
      {!canonical && (
        <div className="profilebody">
          {!company && (
            <section>
              <h3>{t("Contact details")}</h3>
              <div className="line property">
                <span>{t("Email")}</span>
                <span>{f.email || t("No email")}</span>
              </div>
              {firm ? (
                <button className="line property" onClick={() => jump(firm)}>
                  <span>{t("Company")}</span>
                  <span>
                    <Avatar row={firm} />
                    {companyName}
                    <ChevronRight />
                  </span>
                </button>
              ) : (
                companyName && (
                  <div className="line property">
                    <span>{t("Company")}</span>
                    <span>{companyName}</span>
                  </div>
                )
              )}
              {extra.map(
                ([label, value]) =>
                  value && (
                    <div className="line property" key={label}>
                      <span>{t(label)}</span>
                      <span>{value}</span>
                    </div>
                  ),
              )}
            </section>
          )}
          <section>
            <h3>{t(company ? "Applications" : "Linked applications")}</h3>
            {jobs.map((job) => {
              const parent = data.byId.get(job.parent!)!;
              const status = job.fields.status;
              return (
                <button
                  className="line job"
                  key={job.id}
                  onClick={() =>
                    edit({ kind: "application", parent, row: job })
                  }
                >
                  {company ? <BriefcaseBusiness /> : <Avatar row={parent} />}
                  <span>
                    {job.fields.name}
                    {!company && parent !== firm && (
                      <small>{parent.fields.name}</small>
                    )}
                  </span>
                  <span className="state" data-tone={tone(status)}>
                    {t(status)}
                  </span>
                  <ChevronRight />
                </button>
              );
            })}
            {!jobs.length && <p>{t("No applications yet")}</p>}
          </section>
          {company && (
            <section>
              <h3>{t("Contacts")}</h3>
              {contacts.map((c) => (
                <button
                  className="line person"
                  key={c.id}
                  onClick={() => jump(c)}
                >
                  <Avatar row={c} />
                  <span>
                    <b>{c.fields.name}</b>
                    <small>{c.fields.position || c.fields.email}</small>
                  </span>
                  <ChevronRight />
                </button>
              ))}
              {!contacts.length && <p>{t("No contacts yet")}</p>}
            </section>
          )}
          {stages.length > 0 && (
            <section>
              <h3>{t("Stages")}</h3>
              {stages.map((stage) => {
                const job = data.byId.get(stage.parent!)!;
                return (
                  <button
                    className="line job"
                    key={stage.id}
                    onClick={() =>
                      edit({ kind: "stage", row: stage, parent: job })
                    }
                  >
                    <CalendarDays />
                    <span>
                      {t(stage.fields.name)}
                      <small>
                        {[job.fields.name, stage.fields.date, stage.fields.time]
                          .filter(Boolean)
                          .join(" · ")}
                      </small>
                    </span>
                    <span
                      className="state"
                      data-tone={tone(stage.fields.status)}
                    >
                      {t(stage.fields.status)}
                    </span>
                    <ChevronRight />
                  </button>
                );
              })}
            </section>
          )}
          {f.history && (
            <section>
              <h3>{t("Relationship history")}</h3>
              <p className="notes">{f.history}</p>
            </section>
          )}
          {f.notes && (
            <section>
              <h3>{t("Notes")}</h3>
              <p className="notes">{f.notes}</p>
            </section>
          )}
        </div>
      )}
    </article>
  );
}
