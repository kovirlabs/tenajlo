import { useState } from "react";
import type { AppError } from "../../bindings";
import { chooseFile, getGlobalIdentity } from "../../api/settings";
import { useIdentityForm } from "../../hooks/useIdentityForm";
import { IdentityFields } from "../IdentityFields";
import { useAppStore } from "../../stores/appStore";
import { useSettingsStore } from "../../stores/settingsStore";
import { InlineError } from "../InlineError";
import { useT } from "../../i18n";

/** Git identity (global config, after explicit Save) and which git program to use. */
export function GitPanel() {
  return (
    <div className="form">
      <IdentityForm />
      <GitLocation />
    </div>
  );
}

function IdentityForm() {
  const form = useIdentityForm(async () => {
    const res = await getGlobalIdentity();
    return res.status === "ok" ? res.data : {};
  });
  const [saved, setSaved] = useState(false);
  const { t } = useT();

  return (
    <form
      className="settings-group form"
      onSubmit={(e) => {
        e.preventDefault();
        setSaved(false);
        void form.save().then(setSaved);
      }}
    >
      <h3>{t("gitPanel.identityTitle")}</h3>
      <p className="muted">{t("gitPanel.identityHelp")}</p>
      <IdentityFields form={form} />
      <InlineError error={form.error} />
      <div className="dialog-actions">
        {saved && <span className="muted">{t("gitPanel.saved")}</span>}
        <button type="submit" disabled={!form.loaded || !form.valid || form.saving}>
          {t("gitPanel.saveIdentity")}
        </button>
      </div>
    </form>
  );
}

function GitLocation() {
  const gitPath = useSettingsStore((s) => s.settings?.gitPath ?? null);
  const update = useSettingsStore((s) => s.update);
  const check = useAppStore((s) => s.gitCheck);
  const recheck = useAppStore((s) => s.recheckGit);
  const [error, setError] = useState<AppError | null>(null);
  const { t, tx } = useT();

  const apply = async (path: string | null) => {
    const err = await update({ gitPath: path });
    setError(err);
    if (!err) await recheck();
  };
  const choose = async () => {
    const path = await chooseFile(t("gitPanel.chooseGit"));
    if (path) await apply(path);
  };

  const info = check.phase === "ready" ? check.info : null;
  return (
    <div className="settings-group">
      <h3>{t("gitPanel.programTitle")}</h3>
      {info && (
        <p className="muted">
          {tx(gitPath ? "gitPanel.usingChosen" : "gitPanel.using", {
            version: `${info.version.major}.${info.version.minor}.${info.version.patch}`,
            path: <code>{info.path}</code>,
          })}
        </p>
      )}
      {info && (
        <p className="muted">
          {info.lfsVersion
            ? t("gitPanel.lfsVersion", { version: info.lfsVersion })
            : t("gitPanel.lfsMissing")}
        </p>
      )}
      <InlineError error={error} />
      <div className="dialog-actions">
        {gitPath && (
          <button type="button" className="secondary" onClick={() => void apply(null)}>
            {t("gitPanel.useDefault")}
          </button>
        )}
        <button type="button" className="secondary" onClick={() => void choose()}>
          {t("gitPanel.chooseAnother")}
        </button>
      </div>
    </div>
  );
}
