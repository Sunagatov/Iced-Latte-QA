import { createRoot } from "react-dom/client";
import { useState, useEffect, useRef } from "react";
import "./style.css";
import { Board } from "./Board";
import { Editor } from "./Editor";
import { Exchange } from "./Exchange";
import { Icon, Logo, CompanyLinks, Badge, Button, I18n, useT } from "./ui";
import {
  identify,
  read,
  login,
  logout,
  Writer,
  RequestError,
} from "./transport";
import {
  translate,
  tree,
  type Fields,
  type Row,
  type State,
  type Edit,
} from "./model";
const pages = {
  board: "Interviews",
  catalogue: "Company catalogue",
  contacts: "Contacts",
  settings: "Settings",
};
type Page = keyof typeof pages;
const icons = {
  board: "board",
  catalogue: "building",
  contacts: "users",
  settings: "settings",
};
const media = matchMedia("(max-width:900px)");
function Brand() {
  return (
    <>
      <span className="brandmark" aria-hidden="true">
        <svg viewBox="0 0 24 24">
          <path d="M5 19V5h5v14zM14 19v-9h5v9M14 5h5" />
        </svg>
      </span>
      <strong>
        intervia<span style={{ color: "var(--accent)" }}>.</span>
      </strong>
    </>
  );
}
function SignIn({
  session,
  open,
}: {
  session: Awaited<ReturnType<typeof identify>>;
  open: () => void;
}) {
  const [error, setError] = useState(
      new URLSearchParams(location.search).has("denied")
        ? "Google sign-in failed. Please try again."
        : "",
    ),
    [busy, setBusy] = useState(false);
  const t = translate(navigator.language.split("-")[0]);
  return (
    <main className="auth">
      <article className="pagecard">
        <div className="brand">
          <Brand />
        </div>
        <h1>{t(session.google ? "Sign in or sign up" : "Sign in")}</h1>
        {session.google && (
          <>
            <a className="btn google" href="/oauth2/authorization/google">
              <svg viewBox="0 0 18 18" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M17.64 9.205c0-.638-.057-1.252-.164-1.841H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.909c1.702-1.567 2.683-3.875 2.683-6.615Z"
                />
                <path
                  fill="#34A853"
                  d="M9 18c2.43 0 4.467-.806 5.957-2.18l-2.91-2.259c-.805.54-1.836.86-3.047.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A9 9 0 0 0 9 18Z"
                />
                <path
                  fill="#FBBC05"
                  d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A9 9 0 0 0 0 9c0 1.452.348 2.827.957 4.042Z"
                />
                <path
                  fill="#EA4335"
                  d="M9 3.58c1.321 0 2.507.454 3.44 1.345l2.58-2.582C13.463.892 11.426 0 9 0A9 9 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58Z"
                />
              </svg>
              {t("Continue with Google")}
            </a>
            <p className="signup-note">
              {t("Your first Google sign-in creates a private workspace.")}
            </p>
            {session.password && (
              <div className="auth-divider">
                {t("Or sign in with a password")}
              </div>
            )}
          </>
        )}
        {session.password && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                if ((await login(e.currentTarget)).authenticated) open();
                else setError("Sign-in denied.");
              } catch (e) {
                setError(
                  e instanceof RequestError && e.status === 429
                    ? "Try again in a minute."
                    : "Sign-in denied.",
                );
              } finally {
                setBusy(false);
              }
            }}
          >
            <label className="field">
              {t("Email")}
              <input
                autoComplete="username"
                type="email"
                required
                name="email"
              />
            </label>
            <label className="field">
              {t("Password")}
              <input
                type="password"
                required
                autoComplete="current-password"
                name="password"
              />
            </label>
            <button type="submit" className="btn primary" disabled={busy}>
              {t("Sign in")}
            </button>
          </form>
        )}
        {error && <p role="alert">{t(error)}</p>}
      </article>
    </main>
  );
}
function Workspace({ initial, owner }: { initial: State; owner: boolean }) {
  const [state, setState] = useState(initial),
    [prefs, setPrefs] = useState(initial.prefs),
    [page, setPage] = useState<Page>("board");
  const p = useRef(prefs);
  const [error, setError] = useState(0),
    [writer] = useState(() => new Writer(initial.revision, setState, setError));
  const [edit, setEdit] = useState<Edit>(),
    [exchange, setExchange] = useState(""),
    [narrow, setNarrow] = useState(media.matches),
    [mobile, setMobile] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const [deleting, setDeleting] = useState<Row>(),
    dialog = useRef<HTMLDialogElement>(null);
  const { get } = tree(state.rows);
  const t = translate(prefs.lang);
  function change(f: Fields) {
    p.current = { ...p.current, ...f };
    setPrefs(p.current);
    void writer.send([{ action: "prefs", fields: p.current }]);
  }
  useEffect(() => {
    const reset = () => {
      setNarrow(media.matches);
      setMobile(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape" && mobile) {
        setMobile(false);
        menuButton.current?.focus();
      }
    };
    const unload = (e: BeforeUnloadEvent) => {
      if (writer.queue.length) {
        e.preventDefault();
      }
    };
    media.addEventListener("change", reset);
    window.addEventListener("keydown", esc);
    window.addEventListener("beforeunload", unload);
    return () => {
      media.removeEventListener("change", reset);
      window.removeEventListener("keydown", esc);
      window.removeEventListener("beforeunload", unload);
    };
  }, [writer, mobile]);
  useEffect(() => {
    document.documentElement.lang = prefs.lang || "en";
    document.body.classList.toggle("dark", prefs.theme === "dark");
    document.body.classList.toggle("sidebar-collapsed", !!prefs.folded);
  }, [prefs]);
  useEffect(() => {
    if (deleting) dialog.current?.showModal();
  }, [deleting]);
  function nav(key: Page) {
    setPage(key);
    setMobile(false);
    window.scrollTo(0, 0);
  }
  function sidebar() {
    if (narrow) setMobile(!mobile);
    else change({ folded: prefs.folded ? "" : "1" });
  }
  const theme = prefs.theme === "dark";
  const apps = deleting?.kind === "company" ? get(deleting.id) : [];
  const stages =
    deleting?.kind === "application"
      ? get(deleting.id)
      : apps.flatMap((a) => get(a.id));
  function created(e: Edit) {
    if (e.parent) {
      const open = new Set(
        (p.current.expanded || "").split(",").filter(Boolean),
      );
      open.add(e.parent.id);
      if (e.parent.parent) open.add(e.parent.parent);
      change({ expanded: [...open].join(",") });
    }
  }
  const commit = writer.send;
  return (
    <I18n.Provider value={t}>
      <div className="shell">
        <header className="top">
          <button
            type="button"
            className="brand"
            onClick={() => nav("board")}
            aria-label={t("Intervia home")}
          >
            <Brand />
          </button>
          <button
            type="button"
            ref={menuButton}
            id="burger"
            className="iconbtn burger"
            aria-label={t(mobile ? "Close menu" : "Toggle sidebar")}
            aria-expanded={narrow ? mobile : !prefs.folded}
            aria-controls="sidebar"
            onClick={sidebar}
          >
            <Icon name={mobile ? "x" : "menu"} />
          </button>
        </header>
        <aside className={"side " + (mobile ? "open" : "")} id="sidebar">
          <nav className="nav" id="nav">
            {(Object.keys(pages) as Page[]).map((k) => (
              <button
                type="button"
                key={k}
                className={k === page ? "active" : ""}
                aria-current={k === page ? "page" : undefined}
                onClick={() => nav(k)}
              >
                <Icon name={icons[k]} />
                <span>{t(pages[k])}</span>
              </button>
            ))}
          </nav>
          <div className="spacer" />
          <button
            type="button"
            id="theme"
            className="theme-toggle"
            onClick={() => change({ theme: theme ? "light" : "dark" })}
          >
            <Icon name={theme ? "sun" : "moon"} />
            {t(theme ? "Light mode" : "Dark mode")}
          </button>
        </aside>
        <button
          type="button"
          aria-hidden="true"
          tabIndex={-1}
          className={"nav-backdrop " + (mobile ? "show" : "")}
          onClick={() => setMobile(false)}
        />
        <main className="main" inert={mobile}>
          <div className="content" id="content">
            {page === "board" && (
              <Board
                state={state}
                p={prefs}
                commit={commit}
                change={change}
                edit={setEdit}
                remove={setDeleting}
              />
            )}
            {page === "catalogue" && (
              <>
                <div className="page-top-actions">
                  <h1>{t(pages[page])}</h1>
                  <button
                    type="button"
                    className="btn compact add-company"
                    aria-label={t("New company")}
                    onClick={() => setEdit({ kind: "company" })}
                  >
                    <Icon name="plus" />
                  </button>
                </div>
                <div className="pagecards">
                  {get("company").map((r) => (
                    <article className="pagecard" key={r.id}>
                      <Logo row={r} />
                      <h3>{r.fields.name}</h3>
                      <p>{t(r.fields.industry || "Other")}</p>
                      <CompanyLinks row={r} />
                      <Badge
                        status={
                          r.catalog
                            ? "Approved"
                            : r.review === "rejected"
                              ? "Rejected"
                              : "Pending approval"
                        }
                      />
                      <div className="actions-pair">
                        <Button
                          label="Edit"
                          icon="edit"
                          click={() => setEdit({ kind: "company", row: r })}
                        />
                        {owner &&
                          r.review === "pending" &&
                          (["approve", "reject"] as const).map((action) => (
                            <Button
                              key={action}
                              label={action}
                              click={() => {
                                if (
                                  confirm(
                                    t(
                                      action === "approve"
                                        ? "Share only this name in the catalogue?"
                                        : "Reject this submission?",
                                    ) +
                                      " " +
                                      r.fields.name,
                                  )
                                )
                                  void commit([{ id: r.id, action }]);
                              }}
                            />
                          ))}
                      </div>
                    </article>
                  ))}
                  {state.catalogue
                    .filter(
                      (c) => !get("company").some((r) => r.catalog === c.id),
                    )
                    .map((c) => (
                      <article className="pagecard" key={c.id}>
                        <h3>{c.name}</h3>
                        <Button
                          label="Add to board"
                          icon="plus"
                          click={() =>
                            setEdit({ kind: "company", canonical: c })
                          }
                        />
                      </article>
                    ))}
                </div>
              </>
            )}
            {page === "contacts" && (
              <>
                <div className="page-top-actions">
                  <h1>{t(pages[page])}</h1>
                  <Button
                    icon="plus"
                    label="New contact"
                    click={() => setEdit({ kind: "contact" })}
                  />
                </div>
                <div className="pagecards">
                  {get("contact").map((r) => (
                    <article key={r.id} className="pagecard">
                      <div className="avatar">{r.fields.name[0]}</div>
                      <h3>{r.fields.name}</h3>
                      <p>
                        {[r.fields.position, r.fields.company]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                      <p>{r.fields.email}</p>
                      <Button
                        label="Edit"
                        icon="edit"
                        click={() => setEdit({ kind: "contact", row: r })}
                      />
                    </article>
                  ))}
                </div>
              </>
            )}
            {page === "settings" && (
              <h1 className="settings-title">{t(pages[page])}</h1>
            )}
            {page === "settings" && (
              <Settings
                state={state}
                change={change}
                lang={prefs.lang || "en"}
                exchange={setExchange}
                add={(kind, fields) =>
                  void commit([{ action: "vocab", kind, fields }])
                }
                signout={async () => {
                  if (!writer.queue.length)
                    try {
                      await logout();
                    } catch {
                      setError(401);
                    }
                  else setError(425);
                }}
              />
            )}
          </div>
        </main>
      </div>
      {edit && (
        <Editor
          spec={edit}
          state={state}
          commit={commit}
          close={() => setEdit(undefined)}
          remove={setDeleting}
          created={created}
        />
      )}
      {exchange && (
        <Exchange
          mode={exchange}
          state={state}
          commit={commit}
          close={() => setExchange("")}
          print={() => {
            setExchange("");
            nav("board");
            setTimeout(() => window.print(), 150);
          }}
        />
      )}
      {deleting && (
        <dialog ref={dialog} onCancel={() => setDeleting(undefined)}>
          <h3>
            {t("Delete")} {deleting.fields.name}?
          </h3>
          <p>
            {t("Private applications")}: {apps.length} · {t("Stages")}:{" "}
            {stages.length}
          </p>
          <div className="actions-pair">
            <button
              type="button"
              className="btn"
              autoFocus
              onClick={() => setDeleting(undefined)}
            >
              {t("Cancel")}
            </button>
            <Button
              label="Delete"
              style="danger"
              click={() => {
                setDeleting(undefined);
                void commit(
                  [
                    {
                      action: "delete",
                      id: deleting.id,
                      applications: apps.length,
                      stages: stages.length,
                    },
                  ],
                  () => setEdit(undefined),
                );
              }}
            />
          </div>
        </dialog>
      )}
      {!!error && (
        <div className="failure" role="alert">
          {t(
            error === 409
              ? "Another session changed the board. Copy your edit before reloading."
              : error === 401 || error === 403
                ? "Session expired. Sign in again."
                : error === 422
                  ? "Invalid or duplicate record. Check your changes."
                  : error === 425
                    ? "Wait for saving to finish."
                    : "Save failed. Your changes are still here.",
          )}
          {writer.blocked ? (
            <>
              {error >= 500 && (
                <Button
                  label="Retry"
                  click={() => {
                    setError(0);
                    writer.blocked = false;
                    void writer.drain();
                  }}
                />
              )}
              <Button label="Reload" click={() => location.reload()} />
            </>
          ) : (
            <Button label="Close" click={() => setError(0)} />
          )}
        </div>
      )}
    </I18n.Provider>
  );
}
function Settings({
  state,
  lang,
  change,
  exchange,
  add,
  signout,
}: {
  state: State;
  lang: string;
  change: (f: Fields) => void;
  exchange: (s: string) => void;
  add: (k: string, v: Fields) => void;
  signout: () => void;
}) {
  const t = useT();
  function create(k: string, label: string) {
    const name = prompt(t(label))?.trim();
    if (!name) return;
    add(k, {
      name,
      closed:
        k === "statuses" && confirm(t("Treat this status as closed?"))
          ? "true"
          : "false",
    });
  }
  return (
    <div className="pagecards">
      <article className="pagecard">
        <h3>{t("Language")}</h3>
        <p>{t("Choose your preferred language.")}</p>
        <label className="field">
          <select
            className="lang settings-language"
            id="lang"
            aria-label={t("Language")}
            value={lang}
            onChange={(e) => change({ lang: e.target.value })}
          >
            <option value="en">English</option>
            <option value="ru">Русский</option>
          </select>
        </label>
      </article>
      <article className="pagecard">
        <h3>{t("Custom application status")}</h3>
        <p>
          {state.vocab.statuses?.join(", ") || t("No custom statuses yet.")}
        </p>
        <Button
          label="Add status"
          icon="plus"
          click={() => create("statuses", "New application status")}
        />
      </article>
      <article className="pagecard">
        <h3>{t("Data management")}</h3>
        <p>{t("Import or export recruitment records.")}</p>
        <div className="actions-pair">
          <Button
            label="Import"
            icon="upload"
            click={() => exchange("import")}
          />
          <Button
            label="Export"
            icon="download"
            click={() => exchange("export")}
          />
        </div>
      </article>
      <article className="pagecard">
        <h3>{t("Personal account")}</h3>
        <p>{t("Times use Europe/London.")}</p>
        <Button label="Sign out" click={signout} />
      </article>
      {[
        ["types", "Stage type"],
        ["industries", "Industry"],
        ["categories", "Category"],
      ].map(([k, l]) => (
        <article key={k} className="pagecard">
          <h3>{t(l)}</h3>
          <p>{state.vocab[k]?.join(", ") || "—"}</p>
          <Button label="Add" icon="plus" click={() => create(k, l)} />
        </article>
      ))}
    </div>
  );
}
const root = createRoot(document.getElementById("root")!);
async function start() {
  try {
    const session = await identify();
    if (session.authenticated)
      root.render(<Workspace initial={await read()} owner={session.owner} />);
    else root.render(<SignIn session={session} open={start} />);
  } catch {
    root.render(
      <main className="auth">
        <button type="button" className="btn" onClick={start}>
          {translate(navigator.language.split("-")[0])(
            "Connection failed. Retry",
          )}
        </button>
      </main>,
    );
  }
}
window.addEventListener("pageshow", (event) => {
  if (event.persisted) location.reload();
});
await start();
