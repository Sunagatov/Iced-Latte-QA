import { useState } from "react";
import { norm, type Commit, type Row } from "./model";
import { LibraryDialog } from "./LibraryDialog";
import { Avatar } from "./Profile";
import { useT } from "./ui";

export function Review({
  pending,
  commit,
  close,
}: {
  pending: Row[];
  commit: Commit;
  close: () => void;
}) {
  const t = useT();
  const [choices, setChoices] = useState<Record<string, "approve" | "reject">>(
    {},
  );
  const [saving, setSaving] = useState(false),
    [error, setError] = useState(false),
    [query, search] = useState("");
  const visible = pending.filter((r) =>
    norm(r.fields.name).includes(norm(query)),
  );
  const selected = pending.filter((r) => choices[r.id]);
  async function save() {
    setSaving(true);
    setError(false);
    // Each approval publishes a name. Only write explicit choices, in revision order.
    for (const r of selected) {
      if (!(await commit([{ id: r.id, action: choices[r.id] }]))) {
        setSaving(false);
        setError(true);
        return;
      }
    }
    close();
  }
  return (
    <LibraryDialog title="Company names" close={close} busy={saving}>
      <p>
        {t(
          "Approving shares only the company name. Other details stay private.",
        )}
      </p>
      {pending.length > 0 ? (
        <input
          type="text"
          value={query}
          placeholder={t("Search companies")}
          aria-label={t("Search companies")}
          onChange={(e) => search(e.target.value)}
        />
      ) : (
        <p>{t("All caught up")}</p>
      )}
      <div className="options">
        {!visible.length && pending.length > 0 && <p>{t("No matches")}</p>}
        {visible.map((row) => (
          <div className="line decision" key={row.id}>
            <Avatar row={row} />
            <b>{row.fields.name}</b>
            {choices[row.id] ? (
              <>
                <small>
                  {t(choices[row.id] === "approve" ? "Approve" : "Reject")}
                </small>
                <button
                  className="lib-btn"
                  disabled={saving}
                  onClick={() => {
                    const next = { ...choices };
                    delete next[row.id];
                    setChoices(next);
                  }}
                >
                  {t("Undo")}
                </button>
              </>
            ) : (
              (["reject", "approve"] as const).map((action) => (
                <button
                  key={action}
                  className={
                    "lib-btn " + (action === "approve" ? "lilac" : "danger")
                  }
                  disabled={saving}
                  onClick={() => setChoices({ ...choices, [row.id]: action })}
                >
                  {t(action === "approve" ? "Approve" : "Reject")}
                </button>
              ))
            )}
          </div>
        ))}
      </div>
      {error && (
        <p role="alert">
          {t("Some decisions could not be saved. Check the pending names.")}
        </p>
      )}
      <footer>
        <button className="lib-btn" disabled={saving} onClick={close}>
          {t("Cancel")}
        </button>
        <button
          className="lib-btn lib-primary"
          disabled={saving || !selected.length}
          onClick={save}
        >
          {t("Save decisions")} ({selected.length})
        </button>
      </footer>
    </LibraryDialog>
  );
}
