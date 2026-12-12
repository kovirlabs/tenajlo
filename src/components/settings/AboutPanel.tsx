import { useState } from "react";
import type { AppError, AppInfo } from "../../bindings";
import { getAppInfo, openLogsFolder } from "../../api/git";
import { openReleasePage } from "../../api/updates";
import { useSettingsStore } from "../../stores/settingsStore";
import { useUpdateStore } from "../../stores/updateStore";
import { InlineError } from "../InlineError";
import { useAsyncEffect } from "../../hooks/useAsyncEffect";
import { useT } from "../../i18n";

/** Version, log files (for bug reports), and where licenses are listed. */
export function AboutPanel() {
  const [info, setInfo] = useState<AppInfo | null>(null);
  const [error, setError] = useState<AppError | null>(null);
  const { t } = useT();

  useAsyncEffect(async (live) => {
    const res = await getAppInfo();
    if (!live()) return;
    if (res.status === "ok") setInfo(res.data);
    else setError(res.error);
  }, []);

  const showLogs = async () => {
    const res = await openLogsFolder();
    setError(res.status === "error" ? res.error : null);
  };

  return (
    <div className="form">
      <div className="settings-group">
        <h3>Tenajlo {info?.version}</h3>
        <p className="muted">{t("aboutPanel.description")}</p>
      </div>
      {info && <UpdatesGroup canUpdate={info.canUpdate} onError={setError} />}
      <div className="settings-group">
        <h3>{t("aboutPanel.logsTitle")}</h3>
        <p className="muted">{t("aboutPanel.logsHelp")}</p>
        {info && (
          <p className="muted">
            <code>{info.logsDir}</code>
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" className="secondary" onClick={() => void showLogs()}>
            {t("aboutPanel.showLogs")}
          </button>
        </div>
      </div>
      <InlineError error={error} />
    </div>
  );
}

/** Settings → About → Updates: the startup check, "Check now", and the release page. */
function UpdatesGroup({
  canUpdate,
  onError,
}: {
  canUpdate: boolean;
  onError: (e: AppError | null) => void;
}) {
  const enabled = useSettingsStore((s) => s.settings?.checkForUpdates ?? false);
  const update = useSettingsStore((s) => s.update);
  const available = useUpdateStore((s) => s.available);
  const upToDate = useUpdateStore((s) => s.upToDate);
  const checking = useUpdateStore((s) => s.checking);
  const updateError = useUpdateStore((s) => s.error);
  const check = useUpdateStore((s) => s.check);
  const { t } = useT();
  const showReleases = async () => {
    const res = await openReleasePage();
    onError(res.status === "error" ? res.error : null);
  };

  if (!canUpdate) {
    return (
      <div className="settings-group">
        <h3>{t("aboutPanel.updatesTitle")}</h3>
        <p className="muted">{t("aboutPanel.noSelfUpdate")}</p>
        <div className="dialog-actions">
          <button type="button" className="secondary" onClick={() => void showReleases()}>
            {t("aboutPanel.openReleasePage")}
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className="settings-group">
      <h3>{t("aboutPanel.updatesTitle")}</h3>
      <label className="radio">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => void update({ checkForUpdates: e.target.checked }).then(onError)}
        />
        {t("aboutPanel.checkOnStart")}
      </label>
      <p className="muted">{t("aboutPanel.updatesHelp")}</p>
      {available ? (
        <p>{t("aboutPanel.available", { version: available.version })}</p>
      ) : (
        upToDate && <p className="muted">{t("aboutPanel.upToDate")}</p>
      )}
      <InlineError error={updateError} />
      <div className="dialog-actions">
        <button
          type="button"
          className="secondary"
          disabled={checking}
          onClick={() => {
            useUpdateStore.setState({ dismissed: false });
            void check(false);
          }}
        >
          {checking ? t("aboutPanel.checking") : t("aboutPanel.checkNow")}
        </button>
      </div>
    </div>
  );
}
