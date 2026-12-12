import { useT } from "../i18n";
import { useUpdateStore } from "../stores/updateStore";
import { InlineError } from "./InlineError";

/** "A new version is available", from the startup check or Settings → About. */
export function UpdateBanner() {
  const { t } = useT();
  const available = useUpdateStore((s) => s.available);
  const dismissed = useUpdateStore((s) => s.dismissed);
  const installing = useUpdateStore((s) => s.installing);
  const percent = useUpdateStore((s) => s.percent);
  const error = useUpdateStore((s) => s.error);
  const install = useUpdateStore((s) => s.install);
  const dismiss = useUpdateStore((s) => s.dismiss);
  if (!available || dismissed) return null;

  return (
    <section className="conflict-banner update-banner" role="status">
      <div>
        <strong>{t("updateBanner.available", { version: available.version })}</strong>{" "}
        {installing
          ? percent === null
            ? t("updateBanner.downloading")
            : t("updateBanner.downloadingPercent", { percent })
          : t("updateBanner.installRestarts")}
        <InlineError error={error} />
      </div>
      {!installing && (
        <div className="account-actions">
          <button type="button" className="secondary" onClick={dismiss}>
            {t("updateBanner.later")}
          </button>
          <button type="button" onClick={() => void install()}>
            {t("updateBanner.installAndRestart")}
          </button>
        </div>
      )}
    </section>
  );
}
