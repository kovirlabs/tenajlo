import { useLockStore } from "../../stores/lockStore";
import { useUiStore } from "../../stores/uiStore";
import { useT } from "../../i18n";

/** Sidebar line for repositories with LFS locks: how many files are locked, and Manage. */
export function LocksLine({ repoId }: { repoId: string }) {
  const available = useLockStore((s) => s.repoId === repoId && s.available);
  const locks = useLockStore((s) => s.locks);
  const { t, tn } = useT();
  if (!available) return null;
  const mine = locks.filter((l) => l.ours).length;
  const summary =
    locks.length === 0
      ? t("locksLine.none")
      : mine > 0
        ? tn("locksLine.lockedMine", locks.length, { mine })
        : tn("locksLine.locked", locks.length);
  return (
    <div className="locks-line">
      <span>{summary}</span>
      <button
        type="button"
        className="link"
        onClick={() => useUiStore.getState().openDialog("locks")}
      >
        {t("locksLine.manage")}
      </button>
    </div>
  );
}
