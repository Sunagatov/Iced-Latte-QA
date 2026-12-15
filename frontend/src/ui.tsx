import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  type ReactNode,
} from "react";
import { paths, tone } from "./words";
import type { Row, Translate } from "./model";
export const I18n = createContext<Translate>((s) => s);
export const useT = () => useContext(I18n);
export function Icon({ name }: { name: string }) {
  // Only paths from the bundled icon set can enter this SVG.
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      dangerouslySetInnerHTML={{
        __html: Object.hasOwn(paths, name) ? paths[name] : paths.brief,
      }}
    />
  );
}
export function Badge({ status }: { status: string }) {
  const t = useT();
  return status ? (
    <span className={"badge " + tone(status)} title={t(status)}>
      {t(status)}
    </span>
  ) : null;
}
export function Logo({ row }: { row: Row }) {
  const f = row.fields;
  return (
    <div className="logo" style={{ color: f.color || "var(--accent)" }}>
      {f.logo || f.name.slice(0, 2).toUpperCase()}
    </div>
  );
}
export function Button({
  label,
  icon,
  click,
  style = "",
  disabled = false,
}: {
  label: string;
  icon?: string;
  click: () => void;
  style?: string;
  disabled?: boolean;
}) {
  const t = useT();
  return (
    <button
      type="button"
      className={"btn " + style}
      onClick={click}
      disabled={disabled}
    >
      {icon && <Icon name={icon} />}
      {t(label)}
    </button>
  );
}
export function Drawer({
  label,
  title,
  children,
  footer,
  close,
  error,
}: {
  label: string;
  title: string;
  children: ReactNode;
  footer: ReactNode;
  close: () => void;
  error?: string;
}) {
  const t = useT(),
    ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const shell = document.querySelector<HTMLElement>(".shell")!,
      prev = document.activeElement as HTMLElement;
    shell.inert = true;
    document.body.classList.add("drawer-open");
    const box = ref.current!;
    const target =
      box.querySelector<HTMLElement>(
        ".drawer-body input:not([readonly]),.drawer-body select,.drawer-body button",
      ) || box.querySelector("button")!;
    target.focus({ preventScroll: true });
    return () => {
      shell.inert = false;
      document.body.classList.remove("drawer-open");
      prev?.focus({ preventScroll: true });
    };
  }, []);
  useLayoutEffect(() => {
    function handle(e: KeyboardEvent) {
      if (document.querySelector("dialog[open]")) return;
      if (e.key === "Tab" && ref.current) {
        const nodes = ref.current.querySelectorAll<HTMLElement>(
          "button:enabled,input:enabled,textarea,select,[contenteditable=true]",
        );
        const first = nodes[0],
          last = nodes[nodes.length - 1];
        if (
          (e.shiftKey && document.activeElement === first) ||
          (!e.shiftKey && document.activeElement === last)
        ) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus();
        }
      }
      if (e.key === "Escape") {
        e.preventDefault();
        close();
      }
    }
    document.addEventListener("keydown", handle);
    return () => document.removeEventListener("keydown", handle);
  }, [close]);
  return (
    <>
      <button
        type="button"
        tabIndex={-1}
        aria-label={t("Close")}
        id="overlay"
        className="overlay show"
        onClick={close}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawerTitle"
        ref={ref}
        className="drawer show"
        id="drawer"
      >
        <div className="drawer-top">
          <div>
            <div className="eyebrow">{t(label)}</div>
            <h2 id="drawerTitle">{title}</h2>
          </div>
          <button
            type="button"
            className="iconbtn"
            onClick={close}
            aria-label={t("Close")}
          >
            <Icon name="x" />
          </button>
        </div>
        <div className="drawer-body" id="drawerBody">
          {children}
        </div>
        <output className="editor-error">{error && t(error)}</output>
        <div className="drawer-footer">{footer}</div>
      </aside>
    </>
  );
}
