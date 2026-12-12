import { useState } from "react";
import type { LfsLock } from "../../bindings";
import { formatRelative } from "../../lib/time";
import { useLockStore } from "../../stores/lockStore";
import { useUiStore } from "../../stores/uiStore";
import { ConfirmDialog } from "../ConfirmDialog";
import { InlineError } from "../InlineError";
import { Modal } from "../Modal";
import { lockLabel } from "./LockBadge";
import { useT } from "../../i18n";

/** File locks (spec §8.1, v1.4): every lock, unlock / force unlock, and lock a file. */
export function LocksDialog({ repoId }: { repoId: string }) {
  const open = useUiStore((s) => s.dialog === "locks");
  const close = () => useUiStore.getState().openDialog(null);
  const { locks, error, loading, busy, load, lockPicked, unlock } = useLockStore();
  const [forcing, setForcing] = useState<LfsLock | null>(null);
  const { t, tx } = useT();

  return (
    <>
      <Modal open={open && forcing === null} title={t("locksDialog.title")} onClose={close}>
        <p className="muted">{t("locksDialog.intro")}</p>
        <InlineError error={error} />
        {locks.length === 0 ? (
          <p className="pane-message muted">
            {loading ? t("locksDialog.loading") : t("locksDialog.empty")}
          </p>
        ) : (
          <ul className="locks-list" aria-label={t("locksDialog.listLabel")}>
            {locks.map((l) => (
              <li key={l.id}>
                <span className="locks-path" title={l.path}>
                  {l.path}
                </span>
                <span className="muted">
                  {lockLabel(l)}
                  {l.lockedAt && ` · ${formatRelative(l.lockedAt)}`}
                </span>
                {l.ours ? (
                  <button
                    type="button"
                    className="secondary"
                    disabled={busy}
                    onClick={() => void unlock(l, false)}
                  >
                    {t("locksDialog.unlock")}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="secondary"
                    disabled={busy}
                    onClick={() => setForcing(l)}
                  >
                    {t("locksDialog.forceUnlockEllipsis")}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        <div className="dialog-actions">
          <button
            type="button"
            className="secondary"
            disabled={loading}
            onClick={() => void load(repoId, false)}
          >
            {t("common.refresh")}
          </button>
          <button
            type="button"
            className="secondary"
            disabled={busy}
            onClick={() => void lockPicked()}
          >
            {t("locksDialog.lockFile")}
          </button>
          <button type="button" onClick={close}>
            {t("common.done")}
          </button>
        </div>
      </Modal>
      <ConfirmDialog
        open={forcing !== null}
        title={t("locksDialog.forceTitle")}
        confirmLabel={t("locksDialog.forceUnlock")}
        onCancel={() => setForcing(null)}
        onConfirm={() => {
          const lock = forcing;
          setForcing(null);
          if (lock) void unlock(lock, true);
        }}
      >
        <p>
          {forcing?.owner
            ? tx("locksDialog.forceBody", {
                path: <code>{forcing.path}</code>,
                owner: forcing.owner,
              })
            : tx("locksDialog.forceBodySomeone", { path: <code>{forcing?.path}</code> })}
        </p>
      </ConfirmDialog>
    </>
  );
}
