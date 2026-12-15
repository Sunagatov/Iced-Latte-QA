import {
  useState,
  useMemo,
  useRef,
  useEffect,
  useLayoutEffect,
  type KeyboardEvent,
} from "react";
import {
  Search,
  SlidersHorizontal,
  Plus,
  X,
  ChevronRight,
  Check,
} from "lucide-react";
import { useT } from "./ui";
import { norm, type State, type Edit, type Row, type Commit } from "./model";
import { directory, type Section } from "./relationships";
import { Profile, Avatar } from "./Profile";
import { Review } from "./Review";

const filters = {
  contacts: ["All contacts", "With email", "With applications"],
  catalogue: [
    "All companies",
    "With open applications",
    "Pending review",
    "Approved",
    "Rejected",
  ],
};
const empty = {
  query: "",
  filter: 0,
  sorted: false,
  selected: "",
  opened: false,
};
type View = typeof empty;
const compact = () => matchMedia("(max-width:760px)").matches;

export function Directory({
  page,
  setPage,
  state,
  edit,
  commit,
  owner,
}: {
  page: Section;
  setPage: (p: Section) => void;
  state: State;
  edit: (e: Edit) => void;
  commit: Commit;
  owner: boolean;
}) {
  const t = useT(),
    company = page === "catalogue";
  const data = useMemo(() => directory(state), [state]);
  const [view, setView] = useState(empty);
  const [filterMenu, toggle] = useState(false),
    [review, showReview] = useState(false);
  const history = useRef<{ page: Section; view: View; y: number }[]>([]);
  const input = useRef<HTMLInputElement>(null),
    list = useRef<HTMLDivElement>(null),
    menu = useRef<HTMLDivElement>(null);
  const { query, filter, sorted, selected, opened } = view;
  const pending = data.catalogue.filter((c) => c.review === "pending");
  const subtitle = (r: Row) =>
    company
      ? t(
          r.fields.industry ||
            (data.shared.has(r.id) ? "Company catalogue" : "Other"),
        )
      : data.employers.get(r.id)?.fields.name ||
        r.fields.company ||
        r.fields.position ||
        r.fields.email;
  const q = norm(query);
  const rows = data[page].filter((r) => {
    const f = r.fields,
      firm = data.employers.get(r.id);
    const jobs = data.jobs.get(r.id) || [];
    if (
      filter === 1 &&
      !(company
        ? jobs.some((a) => !data.closed.has(a.fields.status))
        : !!f.email)
    )
      return false;
    if (filter === 2 && !(company ? r.review === "pending" : jobs.length > 0))
      return false;
    if (filter === 3 && !r.catalog) return false;
    if (filter === 4 && r.review !== "rejected") return false;
    return (
      !q ||
      [
        f.name,
        f.position,
        f.email,
        f.phone,
        f.company,
        f.aliases,
        f.website,
        subtitle(r),
        firm?.fields.aliases,
      ].some((s) => norm(s).includes(q))
    );
  });
  if (sorted) rows.sort((a, b) => a.fields.name.localeCompare(b.fields.name));
  const item = rows.find((r) => r.id === selected) || rows[0];
  const title = company ? "Companies" : "Contacts",
    add = company ? "New company" : "New contact",
    search = company ? "Search companies" : "Search contacts";
  function choose(id: string) {
    if (compact())
      history.current = [
        {
          page,
          view: { ...view, selected: id, opened: false },
          y: window.scrollY,
        },
      ];
    setView({ ...view, selected: id, opened: true });
  }
  function jump(row: Row) {
    if (compact()) history.current.push({ page, view, y: window.scrollY });
    setPage(row.kind === "company" ? "catalogue" : "contacts");
    setView({ ...empty, selected: row.id, opened: true });
  }
  function openEditor(e: Edit) {
    edit({
      ...e,
      onCreated: (id) => {
        history.current = [];
        setView({ ...empty, selected: id, opened: true });
      },
    });
  }
  function back() {
    const prev = history.current.pop();
    if (prev) {
      setPage(prev.page);
      setView(prev.view);
    } else setView({ ...view, opened: false });
    requestAnimationFrame(() => {
      if (!prev?.view.opened) {
        const target = list.current?.querySelector<HTMLButtonElement>(
          "[aria-pressed=true]",
        );
        target?.focus({ preventScroll: true });
        if (!prev) target?.scrollIntoView({ block: "nearest" });
      }
      if (prev) window.scrollTo(0, prev.y);
    });
  }
  function resetSearch() {
    toggle(false);
    history.current = [];
    setView({ ...empty, sorted });
    requestAnimationFrame(() => input.current?.focus());
  }
  useEffect(() => {
    function dismiss(e: PointerEvent) {
      if (!menu.current?.contains(e.target as Node)) toggle(false);
    }
    function key(e: globalThis.KeyboardEvent) {
      if (document.querySelector("dialog[open],.drawer.show,.side.open"))
        return;
      if (e.key === "Escape") {
        if (filterMenu) {
          toggle(false);
          menu.current?.querySelector("button")?.focus();
        } else if (opened && compact()) back();
        else if (query || filter) resetSearch();
      } else if (
        (e.key === "/" && e.target !== input.current) ||
        ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k")
      ) {
        e.preventDefault();
        if (compact()) {
          history.current = [];
          setView({ ...view, opened: false });
          window.scrollTo(0, 0);
        }
        toggle(false);
        requestAnimationFrame(() => {
          input.current?.focus();
          input.current?.select();
        });
      }
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", key);
    };
  });
  useLayoutEffect(() => {
    if (!compact())
      list.current
        ?.querySelector("[aria-pressed=true]")
        ?.scrollIntoView({ block: "nearest" });
    else if (!opened) window.scrollTo(0, 0);
  }, [page, query, filter, sorted, selected, opened]);
  function move(e: KeyboardEvent) {
    const i = Array.from(list.current!.children).indexOf(
      e.target as HTMLElement,
    );
    const next = (
      {
        Home: 0,
        End: rows.length - 1,
        ArrowDown: i + 1,
        ArrowUp: i - 1,
      } as Record<string, number>
    )[e.key];
    if (next === undefined || i < 0) return;
    e.preventDefault();
    if (rows[next]) {
      (list.current!.children[next] as HTMLElement).focus();
      if (!compact()) setView({ ...view, selected: rows[next].id });
    }
  }
  const menuOption = (label: string, on: boolean, change: () => void) => (
    <button
      key={label}
      aria-pressed={on}
      onClick={() => {
        change();
        toggle(false);
        menu.current?.querySelector("button")?.focus();
      }}
    >
      {t(label)}
      {on && <Check />}
    </button>
  );
  return (
    <section
      className={
        "workspace-panel directory " + (opened && item ? "opened" : "")
      }
    >
      <div className="pageheading">
        <h1>
          {t(title)}
          <span className="pillcount" aria-live="polite">
            {rows.length}
          </span>
        </h1>
        <div className="plusrow">
          {owner && company && (
            <button className="btn review" onClick={() => showReview(true)}>
              {t("Review")} <span>{pending.length}</span>
            </button>
          )}
          <button
            className="btn primary"
            aria-label={t(add)}
            onClick={() =>
              openEditor({ kind: company ? "company" : "contact" })
            }
          >
            <Plus />
            <span>{t(add)}</span>
          </button>
        </div>
      </div>
      <div className="split">
        <section className="directoryList" aria-label={t(title)}>
          <div className="searchbar">
            <div className="search query">
              <Search />
              <input
                ref={input}
                aria-label={t(search)}
                placeholder={t(search)}
                value={query}
                onChange={(e) =>
                  setView({
                    ...view,
                    query: e.target.value,
                    selected: "",
                    opened: false,
                  })
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter" && rows.length) choose(rows[0].id);
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    list.current?.querySelector("button")?.focus();
                  }
                }}
              />
              {query && (
                <button
                  aria-label={t("Clear")}
                  onClick={() => {
                    setView({ ...view, query: "", opened: false });
                    input.current?.focus();
                  }}
                >
                  <X />
                </button>
              )}
            </div>
            <div className="anchor" ref={menu}>
              <button
                aria-label={t("Filter")}
                className="round filter"
                aria-expanded={filterMenu}
                aria-pressed={!!filter || sorted}
                onClick={() => toggle(!filterMenu)}
              >
                <SlidersHorizontal />
              </button>
              {filterMenu && (
                <div className="dropdown">
                  <small>{t("Filter by")}</small>
                  {filters[page].map((label, i) =>
                    menuOption(label, i === filter, () =>
                      setView({
                        ...view,
                        filter: i,
                        selected: "",
                        opened: false,
                      }),
                    ),
                  )}
                  <hr />
                  {menuOption("Sort A–Z", sorted, () =>
                    setView({ ...view, sorted: !sorted }),
                  )}
                </div>
              )}
            </div>
          </div>
          {filter > 0 && (
            <button
              className="chip"
              onClick={() => setView({ ...view, filter: 0 })}
            >
              {t(filters[page][filter])}
              <X />
            </button>
          )}
          <div className="list" ref={list} onKeyDown={move}>
            {rows.map((row) => (
              <button
                key={row.id}
                className="entry"
                aria-pressed={row === item}
                onClick={() => choose(row.id)}
              >
                <Avatar row={row} lead={row === item} />
                <span className="ident">
                  <b>{row.fields.name}</b>
                  <small>{subtitle(row)}</small>
                </span>
                <ChevronRight />
              </button>
            ))}
            {!item && (
              <div className="no-result">
                <h3>
                  {t(
                    query || filter
                      ? "No matches"
                      : company
                        ? "No companies yet"
                        : "No contacts yet",
                  )}
                </h3>
                {(query || filter > 0) && (
                  <button className="btn lilac" onClick={resetSearch}>
                    <X />
                    {t("Clear")}
                  </button>
                )}
              </div>
            )}
          </div>
        </section>
        {item ? (
          <Profile
            key={item.id}
            item={item}
            opened={opened}
            data={data}
            back={back}
            jump={jump}
            edit={openEditor}
          />
        ) : (
          <div className="no-result blank">
            <Search />
          </div>
        )}
      </div>
      {owner && company && review && (
        <Review
          pending={pending}
          commit={commit}
          close={() => showReview(false)}
        />
      )}
    </section>
  );
}
