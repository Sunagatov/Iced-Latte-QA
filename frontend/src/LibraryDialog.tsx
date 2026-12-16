import { useLayoutEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { useT } from "./ui";

export function LibraryDialog({
  title,
  close,
  children,
  busy = false,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  busy?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    t = useT();
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    dialog
      .querySelector<HTMLInputElement>("input[type=text]")
      ?.focus({ preventScroll: true });
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-busy={busy}
      aria-labelledby="library-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
      onClick={(e) => {
        if (e.target === ref.current && !busy) close();
      }}
    >
      <div className="dialogIn">
        <div className="modalhead">
          <h2 id="library-title">{t(title)}</h2>
          <button
            className="round soft"
            disabled={busy}
            aria-label={t("Close")}
            onClick={close}
          >
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
