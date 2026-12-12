import { restoreSavedChanges } from "../api/branches";
import { useChangesStore } from "../stores/changesStore";
import { useT } from "../i18n";

/** Shown when Tenajlo saved changes on this branch during an earlier switch. */
export function SavedChangesBanner() {
  const saved = useChangesStore((s) => s.saved);
  const busy = useChangesStore((s) => s.busy);
  const mutate = useChangesStore((s) => s.mutate);
  const { t } = useT();
  if (!saved) return null;
  return (
    <div className="banner" role="status">
      <span>{t("savedChangesBanner.message")}</span>
      <button type="button" disabled={busy} onClick={() => void mutate(restoreSavedChanges)}>
        {t("savedChangesBanner.restore")}
      </button>
    </div>
  );
}
