import {
  useState,
  useRef,
  useLayoutEffect,
  useEffect,
  type MouseEvent,
  type KeyboardEvent,
} from "react";
import { Icon, Button, Badge, Logo, useT } from "./ui";
import {
  tabs,
  view,
  london,
  sources,
  interviewFormats,
  unique,
  priorities,
  type Row,
  type Fields,
  type State,
  type Edit,
  type Commit,
} from "./model";
import {
  tone,
  companyStatuses,
  appStatuses,
  stageStatuses,
  industries,
  types,
} from "./words";
type Action = [string, string, () => void];
type Menu = {
  actions: Action[];
  target: HTMLElement;
  x?: number;
  y?: number;
  keyboard: boolean;
};
function Popup({ menu, close }: { menu: Menu; close: () => void }) {
  const t = useT(),
    ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = ref.current!,
      r = menu.target.getBoundingClientRect();
    box.style.left =
      Math.max(
        8,
        Math.min(
          menu.x ?? r.right - box.offsetWidth,
          innerWidth - box.offsetWidth - 8,
        ),
      ) + "px";
    box.style.top =
      Math.max(
        8,
        Math.min(menu.y ?? r.bottom + 5, innerHeight - box.offsetHeight - 8),
      ) + "px";
    if (menu.keyboard) box.querySelector("button")?.focus();
    const outside = (e: PointerEvent) => {
      if (!box.contains(e.target as Node)) close();
    };
    const dismiss = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
      }
    };
    window.addEventListener("pointerdown", outside);
    window.addEventListener("keydown", dismiss);
    return () => {
      window.removeEventListener("pointerdown", outside);
      window.removeEventListener("keydown", dismiss);
    };
  }, [menu, close]);
  return (
    <div
      id="menu"
      role="menu"
      tabIndex={-1}
      className="menu show"
      ref={ref}
      onKeyDown={(e) => {
        const list = [...e.currentTarget.querySelectorAll("button")];
        if (["ArrowDown", "ArrowUp"].includes(e.key)) {
          e.preventDefault();
          list[
            (list.indexOf(e.target as HTMLButtonElement) +
              (e.key === "ArrowDown" ? 1 : -1) +
              list.length) %
              list.length
          ].focus();
        }
      }}
    >
      {menu.actions.map(([label, icon, run]) => (
        <button
          type="button"
          key={label}
          role="menuitem"
          onClick={() => {
            close();
            run();
          }}
        >
          <Icon name={icon} />
          {t(label)}
        </button>
      ))}
    </div>
  );
}
const filters = [
  "company",
  "position",
  "industry",
  "status",
  "priority",
  "stage",
  "year",
  "location",
  "source",
  "referralPerson",
  "department",
  "team",
  "grade",
  "interviewFormat",
  "from",
  "to",
  "salary",
  "currency",
  "sort",
  "query",
  "quick",
];
export function Board({
  state,
  p,
  change,
  commit,
  edit,
  remove,
}: {
  state: State;
  p: Fields;
  change: (f: Fields) => void;
  commit: Commit;
  edit: (e: Edit) => void;
  remove: (r: Row) => void;
}) {
  const t = useT(),
    [menu, setMenu] = useState<Menu>(),
    drag = useRef<Row | null>(null);
  const [now, setNow] = useState(() => london());
  useEffect(() => {
    const id = setInterval(() => setNow(london()), 60000);
    return () => clearInterval(id);
  }, []);
  const { get, byId, visible, active, shown, counts } = view(state, p, now);
  const open = new Set((p.expanded || "").split(",").filter(Boolean));
  const toggle = (id: string) => {
    if (open.has(id)) open.delete(id);
    else open.add(id);
    change({ expanded: [...open].join(",") });
  };
  const editRow = (r: Row) =>
    edit({ kind: r.kind, row: r, parent: byId.get(r.parent || "") });
  const available = visible.filter((r) => r.kind !== "stage").map((r) => r.id);
  const collapse = available.some((id) => open.has(id));
  const viewMenu: Action[] = [
    [
      collapse ? "Collapse all" : "Expand all",
      "expand",
      () => {
        available.forEach((id) => (collapse ? open.delete(id) : open.add(id)));
        change({ expanded: [...open].join(",") });
      },
    ],
    [
      p.hidden ? "Hide hidden" : "Show hidden",
      p.hidden ? "eyeoff" : "eye",
      () => change({ hidden: p.hidden ? "" : "1" }),
    ],
    [
      p.noDate ? "Show date & time" : "Hide date & time",
      "columns",
      () => change({ noDate: p.noDate ? "" : "1" }),
    ],
    [
      p.noResult ? "Show result / progress" : "Hide result / progress",
      "columns",
      () => change({ noResult: p.noResult ? "" : "1" }),
    ],
  ];
  function filter(key: string, value: string) {
    const next = { ...p, [key]: value };
    const expanded = view(state, next, now)
      .visible.filter((r) => r.kind !== "stage")
      .map((r) => r.id)
      .join(",");
    change({ [key]: value, expanded });
  }
  function select(label: string, k: string, choices: string[]) {
    return (
      <label>
        {t(label)}
        <select value={p[k] || ""} onChange={(e) => filter(k, e.target.value)}>
          <option value="">{t("All")}</option>
          {unique([...choices, p[k]]).map((s) => (
            <option key={s} value={s}>
              {[
                "company",
                "position",
                "location",
                "department",
                "team",
                "grade",
                "referralPerson",
              ].includes(k)
                ? s
                : t(s)}
            </option>
          ))}
        </select>
      </label>
    );
  }
  const vals = (kind: string, key: string) =>
    unique(
      state.rows.filter((r) => r.kind === kind).map((r) => r.fields[key]),
    ).sort((a, b) => a.localeCompare(b));
  function order(row: Row, to: number) {
    const ids = get(row.parent || row.kind).map((r) => r.id);
    if (to < 0 || to >= ids.length) return;
    ids.splice(ids.indexOf(row.id), 1);
    ids.splice(to, 0, row.id);
    void commit([{ action: "order", id: row.id, order: ids }]);
  }
  function context(
    e: MouseEvent<HTMLElement> | KeyboardEvent<HTMLElement>,
    r: Row,
  ) {
    e.preventDefault();
    e.stopPropagation();
    const { fields: f, kind, id } = r;
    const flip = (key: string) =>
      void commit([
        {
          action: "edit",
          id,
          fields: { [key]: f[key] === "true" ? "false" : "true" },
        },
      ]);
    const at = get(r.parent || kind).indexOf(r);
    const actions: Action[] = [["Open details", "edit", () => editRow(r)]];
    if (kind === "company")
      actions.push(
        [
          "Add application",
          "plus",
          () => edit({ kind: "application", parent: r }),
        ],
        [
          f.pinned === "true" ? "Unpin company" : "Pin company",
          "pin",
          () => flip("pinned"),
        ],
      );
    if (kind === "application")
      actions.push([
        "Add stage",
        "plus",
        () => edit({ kind: "stage", parent: r }),
      ]);
    if (kind === "stage")
      actions.push([
        "Duplicate stage",
        "copy",
        () =>
          void commit([
            {
              action: "create",
              id: crypto.randomUUID(),
              kind,
              parent: r.parent,
              fields: f,
              links: r.links,
            },
          ]),
      ]);
    actions.push(
      [
        f.hidden === "true" ? "Show" : "Hide",
        f.hidden === "true" ? "eye" : "eyeoff",
        () => flip("hidden"),
      ],
      ["Move up", "up", () => order(r, at - 1)],
      ["Move down", "down", () => order(r, at + 1)],
      ["Delete", "trash", () => remove(r)],
    );
    const point =
      "clientX" in e && e.type === "contextmenu"
        ? { x: e.clientX, y: e.clientY }
        : {};
    setMenu({
      target: e.currentTarget,
      actions,
      keyboard: e.type === "keydown" || e.detail === 0,
      ...point,
    });
  }
  const dateFormat = new Intl.DateTimeFormat(
    p.lang === "ru" ? "ru-RU" : "en-GB",
    { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" },
  );
  function renderRow(r: Row) {
    const { kind, id, fields: f } = r,
      isCompany = kind === "company",
      stage = kind === "stage",
      expanded = open.has(id);
    const children = get(id).filter(shown),
      ongoing = children.filter(active).length,
      done = children.filter((s) => s.fields.status === "Completed").length;
    const date = f.date ? dateFormat.format(new Date(f.date)) : "—";
    const toggleBtn = (
      <button
        type="button"
        className={"toggle " + (expanded ? "open" : "")}
        onClick={() => toggle(id)}
        aria-expanded={expanded}
        aria-label={t(expanded ? "Collapse" : "Expand")}
      >
        <Icon name="chevron" />
      </button>
    );
    const sub = isCompany
      ? t(f.industry || "Other") +
        " · " +
        children.length +
        " " +
        t(children.length === 1 ? "application" : "applications")
      : stage
        ? t(f.interviewFormat || "")
        : [f.location, f.jobId, f.grade, f.department, f.team]
            .filter(Boolean)
            .join(" · ");
    const title = (
      <button
        type="button"
        className="titlewrap record-name"
        onClick={() => editRow(r)}
        title={t("Open details")}
      >
        <strong>{stage ? t(f.name) : f.name}</strong>
        {sub && <small>{sub}</small>}
      </button>
    );
    const ic = /coding|technical|assessment/i.test(f.name)
      ? "code"
      : /design/i.test(f.name)
        ? "layers"
        : /offer/i.test(f.name)
          ? "brief"
          : "chat";
    const result = isCompany ? (
      ongoing ? (
        ongoing + " " + t("active")
      ) : (
        "—"
      )
    ) : stage ? (
      <Badge status={f.result} />
    ) : children.length ? (
      <span className="progress">
        <span className="bar">
          <i style={{ width: (100 * done) / children.length + "%" }} />
        </span>
        {done}/{children.length}
      </span>
    ) : (
      "—"
    );
    const meta = isCompany
      ? ongoing && !p.noResult
        ? ongoing + " " + t("active")
        : ""
      : [
          !p.noDate && f.date ? date : "",
          !p.noDate && stage && f.time,
          !p.noResult &&
            (stage
              ? t(f.result || "")
              : done + "/" + children.length + " " + t("stages")),
        ]
          .filter(Boolean)
          .join(" · ");
    const activate = () => (stage ? editRow(r) : toggle(id));
    return (
      <div
        key={id}
        className={"row " + kind + (f.hidden === "true" ? " hiddenrow" : "")}
        role="treeitem"
        aria-level={isCompany ? 1 : stage ? 3 : 2}
        tabIndex={0}
        data-record-id={id}
        data-tone={stage ? undefined : tone(f.status)}
        aria-expanded={stage ? undefined : expanded}
        onClick={(e) => {
          if (!(e.target as Element).closest("button")) activate();
        }}
        onContextMenu={(e) => context(e, r)}
        onKeyDown={(e) => {
          if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10"))
            context(e, r);
          else if (
            e.target === e.currentTarget &&
            ["Enter", " "].includes(e.key)
          ) {
            e.preventDefault();
            activate();
          }
        }}
        draggable={stage}
        onDragStart={(e) => {
          drag.current = r;
          e.dataTransfer.setData("text/plain", id);
          e.currentTarget.classList.add("dragging");
        }}
        onDragEnd={(e) => {
          drag.current = null;
          e.currentTarget.classList.remove("dragging");
        }}
        onDragOver={(e) => {
          if (stage && drag.current?.parent === r.parent) {
            e.preventDefault();
            e.currentTarget.classList.add("dropmark");
          }
        }}
        onDragLeave={(e) => e.currentTarget.classList.remove("dropmark")}
        onDrop={(e) => {
          e.preventDefault();
          e.currentTarget.classList.remove("dropmark");
          if (stage && drag.current?.parent === r.parent && drag.current)
            order(drag.current, get(r.parent!).indexOf(r));
        }}
      >
        <div className="name">
          {isCompany ? (
            <>
              {toggleBtn}
              <Logo row={r} />
              {title}
            </>
          ) : (
            <div className="indent">
              <i className="tree" />
              {!stage && toggleBtn}
              <span className="stageicon">
                <Icon name={stage ? ic : "brief"} />
              </span>
              {title}
            </div>
          )}
        </div>
        <div className="cell-status">
          <Badge status={f.status} />
        </div>
        <div className={"date cell-date" + (p.noDate ? " col-hidden" : "")}>
          {date}
          {stage && f.time && (
            <span className="date-clock">
              {f.time}
              {f.duration ? " · " + f.duration + " " + t("min") : ""}
            </span>
          )}
        </div>
        <div
          className={"muted cell-result" + (p.noResult ? " col-hidden" : "")}
        >
          {result}
        </div>
        <div className="row-actions">
          {isCompany && f.pinned === "true" && (
            <span className="pinned-marker" title={t("Pinned")}>
              <Icon name="pin" />
            </span>
          )}
          <button
            type="button"
            onClick={(e) => context(e, r)}
            aria-label={t("More")}
            title={t("More")}
          >
            <Icon name="more" />
          </button>
        </div>
        <div className="mobilemeta">{meta}</div>
      </div>
    );
  }
  const cols = [
    "minmax(220px,2.5fr)",
    "minmax(116px,1.2fr)",
    !p.noDate && "minmax(128px,1.15fr)",
    !p.noResult && "minmax(88px,.9fr)",
    "55px",
  ]
    .filter(Boolean)
    .join(" ");
  const rows = visible.filter(
    (r) =>
      !r.parent ||
      (open.has(r.parent) &&
        (r.kind !== "stage" || open.has(byId.get(r.parent)!.parent!))),
  );
  return (
    <section className="board">
      <div className="tabs">
        {tabs.map((l, i) => (
          <button
            type="button"
            key={l}
            aria-pressed={(p.quick || "All") === l}
            title={t(
              l === "Upcoming interviews" ? "Upcoming stages" : "Applications",
            )}
            className={"tab " + ((p.quick || "All") === l ? "active" : "")}
            onClick={() => filter("quick", l)}
          >
            {t(l)} <span className="pillcount">{counts[i]}</span>
          </button>
        ))}
      </div>
      <div className="toolbar">
        <div className="search">
          <Icon name="search" />
          <input
            id="search"
            placeholder={t("Search companies, roles, stages…")}
            aria-label={t("Search records")}
            value={p.query || ""}
            onChange={(e) => filter("query", e.target.value)}
          />
        </div>
        <Button
          label="Filters"
          icon="filter"
          click={() => change({ filters: p.filters ? "" : "1" })}
        />
        <div className="right">
          <button
            type="button"
            className="btn compact add-company"
            aria-label={t("New company")}
            title={t("New company")}
            onClick={() => edit({ kind: "company" })}
          >
            <Icon name="plus" />
          </button>
          <button
            type="button"
            className="btn compact"
            aria-label={t("View options")}
            title={t("View options")}
            onClick={(e) =>
              setMenu({
                target: e.currentTarget,
                actions: viewMenu,
                keyboard: !e.detail,
              })
            }
          >
            <Icon name="more" />
          </button>
        </div>
      </div>
      <div className={"filters " + (p.filters ? "show" : "")} id="filters">
        {select("Company", "company", vals("company", "name"))}
        {select("Position", "position", vals("application", "name"))}
        {select("Status", "status", [
          ...companyStatuses,
          ...appStatuses,
          ...stageStatuses,
          ...(state.vocab.statuses || []),
        ])}
        {select("Industry", "industry", [
          ...industries,
          ...vals("company", "industry"),
        ])}
        {select("Priority", "priority", priorities)}
        {select(
          "Year",
          "year",
          unique(state.rows.map((r) => r.fields.date?.slice(0, 4))).sort(
            (a, b) => a.localeCompare(b),
          ),
        )}
        {select("Stage type", "stage", [...types, ...vals("stage", "name")])}
        {select("Interview format", "interviewFormat", interviewFormats)}
        {select("Location", "location", vals("application", "location"))}
        {select("Application source", "source", sources)}
        {select(
          "Referral person",
          "referralPerson",
          vals("application", "referralPerson"),
        )}
        {select("Department", "department", vals("application", "department"))}
        {select("Team", "team", vals("application", "team"))}
        {select("Grade", "grade", vals("application", "grade"))}
        <label>
          {t("Sort")}
          <select
            value={p.sort || "manual"}
            onChange={(e) => change({ sort: e.target.value })}
          >
            <option value="manual">{t("Manual order")}</option>
            <option value="name">{t("Company name")}</option>
          </select>
        </label>
        {["from", "to", "salary"].map((k, i) => (
          <label key={k}>
            {t(["From", "To", "Min salary"][i])}
            <input
              type={i === 2 ? "number" : "date"}
              min={i === 2 ? 0 : undefined}
              placeholder={i === 2 ? "GBP" : undefined}
              style={i === 2 ? { width: 100 } : undefined}
              value={p[k] || ""}
              onChange={(e) => filter(k, e.target.value)}
            />
          </label>
        ))}
        {p.salary && (
          <label>
            {t("Currency")}
            <select
              value={p.currency || "GBP"}
              onChange={(e) => filter("currency", e.target.value)}
            >
              {unique(["GBP", ...vals("application", "currency")]).map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        )}
        <Button
          label="Reset"
          icon="x"
          click={() => change(Object.fromEntries(filters.map((k) => [k, ""])))}
        />
      </div>
      <div className="table" style={{ "--cols": cols } as React.CSSProperties}>
        <div className="table-inner">
          <div className="row head">
            <div>{t("Company / application / stage")}</div>
            <div>{t("Status")}</div>
            <div className={p.noDate ? "col-hidden" : ""}>
              {t("Date & time")}
            </div>
            <div className={p.noResult ? "col-hidden" : ""}>
              {t("Result / progress")}
            </div>
            <div />
          </div>
          <div id="rows" role="tree" tabIndex={-1} aria-label={t("Interviews")}>
            {rows.length ? (
              rows.map(renderRow)
            ) : (
              <div className="empty">
                {t(
                  state.rows.some((r) => r.kind === "company")
                    ? "No matching records. Try clearing the filters."
                    : "Use + to add your first company.",
                )}
              </div>
            )}
          </div>
        </div>
      </div>
      {menu && (
        <Popup
          menu={menu}
          close={() => {
            menu.target.focus({ preventScroll: true });
            setMenu(undefined);
          }}
        />
      )}
    </section>
  );
}
