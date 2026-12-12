import { useState } from "react";
import type { AppError, Editor, EditorOption, PullStrategy, Theme } from "../../bindings";
import { defaultRepositoryFolder } from "../../api/repos";
import { chooseFile, chooseFolder, listEditors } from "../../api/settings";
import { useSettingsStore } from "../../stores/settingsStore";
import { InlineError } from "../InlineError";
import { useAsyncEffect } from "../../hooks/useAsyncEffect";
import { useLanguageStore, useT, type MessageKey } from "../../i18n";

const THEMES: { id: Theme; label: MessageKey }[] = [
  { id: "System", label: "settings.theme.system" },
  { id: "Light", label: "settings.theme.light" },
  { id: "Dark", label: "settings.theme.dark" },
];

/** "Same as this computer" is the empty value: the `language` setting is null (spec §8.4). */
function LanguagePicker() {
  const language = useSettingsStore((s) => s.settings?.language ?? null);
  const update = useSettingsStore((s) => s.update);
  const available = useLanguageStore((s) => s.available);
  const system = useLanguageStore((s) => s.system);
  const { t } = useT();
  const [error, setError] = useState<AppError | null>(null);
  const systemName = available.find((l) => l.code === system)?.name ?? system;
  return (
    <fieldset className="settings-group">
      <legend>{t("settings.language.title")}</legend>
      <select
        aria-label={t("settings.language.title")}
        value={language ?? ""}
        onChange={(e) => {
          const next = e.target.value;
          void update({ language: next === "" ? null : next }).then(setError);
        }}
      >
        <option value="">{t("settings.language.system", { language: systemName })}</option>
        {available.map((l) => (
          <option key={l.code} value={l.code} lang={l.code}>
            {l.name}
          </option>
        ))}
      </select>
      <InlineError error={error} />
    </fieldset>
  );
}

export function AppearancePanel() {
  const theme = useSettingsStore((s) => s.settings?.theme ?? "System");
  const update = useSettingsStore((s) => s.update);
  const { t } = useT();
  return (
    <div className="form">
      <LanguagePicker />
      <fieldset className="settings-group">
        <legend>{t("settings.theme.title")}</legend>
        {THEMES.map((item) => (
          <label key={item.id} className="radio">
            <input
              type="radio"
              name="theme"
              checked={theme === item.id}
              onChange={() => void update({ theme: item.id })}
            />
            {t(item.label)}
          </label>
        ))}
      </fieldset>
    </div>
  );
}

const PULL: { id: PullStrategy; label: MessageKey; help: MessageKey }[] = [
  { id: "FastForwardOnly", label: "settings.pull.safe", help: "settings.pull.safeHelp" },
  { id: "Merge", label: "settings.pull.merge", help: "settings.pull.mergeHelp" },
  { id: "Rebase", label: "settings.pull.rebase", help: "settings.pull.rebaseHelp" },
];

const FETCH_MINUTES = [0, 1, 5, 15, 30, 60];

export function RepositoriesPanel() {
  const settings = useSettingsStore((s) => s.settings);
  const update = useSettingsStore((s) => s.update);
  const [error, setError] = useState<AppError | null>(null);
  const { t, tn } = useT();
  // The real folder (e.g. OneDrive\Documents\Tenajlo), not a made-up "Documents/Tenajlo".
  const [defaultFolder, setDefaultFolder] = useState("");
  useAsyncEffect(
    async (live) => {
      const res = await defaultRepositoryFolder();
      if (live() && res.status === "ok") setDefaultFolder(res.data);
    },
    [settings?.defaultCloneFolder],
  );
  if (!settings) return null;

  const save = async (change: Parameters<typeof update>[0]) => setError(await update(change));
  const choose = async () => {
    const folder = await chooseFolder(t("settings.cloneFolder.choose"));
    if (folder) await save({ defaultCloneFolder: folder });
  };

  return (
    <div className="form">
      <fieldset className="settings-group">
        <legend>{t("settings.cloneFolder.title")}</legend>
        <div className="clone-path">
          <input
            readOnly
            aria-label={t("settings.cloneFolder.label")}
            value={settings.defaultCloneFolder ?? defaultFolder}
          />
          <button type="button" className="secondary" onClick={() => void choose()}>
            {t("common.choose")}
          </button>
          {settings.defaultCloneFolder && (
            <button
              type="button"
              className="secondary"
              onClick={() => void save({ defaultCloneFolder: null })}
            >
              {t("settings.cloneFolder.reset")}
            </button>
          )}
        </div>
      </fieldset>
      <fieldset className="settings-group">
        <legend>{t("settings.pull.title")}</legend>
        {PULL.map((p) => (
          <label key={p.id} className="radio">
            <input
              type="radio"
              name="pull"
              checked={settings.pullStrategy === p.id}
              onChange={() => void save({ pullStrategy: p.id })}
            />
            <span>
              {t(p.label)}
              <span className="muted settings-help">{t(p.help)}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <label>
        {t("settings.fetch.title")}
        <select
          value={settings.backgroundFetchMinutes}
          onChange={(e) => void save({ backgroundFetchMinutes: Number(e.target.value) })}
        >
          {FETCH_MINUTES.map((m) => (
            <option key={m} value={m}>
              {m === 0 ? t("settings.fetch.never") : tn("settings.fetch.every", m)}
            </option>
          ))}
        </select>
      </label>
      <label className="radio">
        <input
          type="checkbox"
          checked={settings.notifyNewCommits}
          disabled={settings.backgroundFetchMinutes === 0}
          onChange={(e) => void save({ notifyNewCommits: e.target.checked })}
        />
        <span>
          {t("settings.notify.label")}
          <span className="settings-help muted">{t("settings.notify.help")}</span>
        </span>
      </label>
      <EditorChoice onError={setError} />
      <InlineError error={error} />
    </div>
  );
}

/** "Open files in": detected editors, plus a custom program. */
function EditorChoice({ onError }: { onError: (e: AppError | null) => void }) {
  const editor = useSettingsStore((s) => s.settings?.editor ?? null);
  const update = useSettingsStore((s) => s.update);
  const [options, setOptions] = useState<EditorOption[]>([]);
  const { t } = useT();

  useAsyncEffect(async (live) => {
    const o = await listEditors();
    if (live()) setOptions(o);
  }, []);

  const save = async (next: Editor) => onError(await update({ editor: next }));
  const chooseCustom = async () => {
    const path = await chooseFile(t("settings.editor.choose"));
    if (path) await save({ kind: "Custom", path });
  };

  return (
    <label>
      {t("settings.editor.title")}
      <span className="clone-path">
        <select
          value={editor?.kind ?? "SystemDefault"}
          onChange={(e) => {
            const kind = e.target.value;
            if (kind === "Custom") void chooseCustom();
            else if (kind === "SystemDefault" || kind === "VsCode" || kind === "NotepadPlusPlus")
              void save({ kind });
          }}
        >
          {options.map((o) => (
            <option key={o.editor.kind} value={o.editor.kind} disabled={!o.available}>
              {o.available ? o.label : t("settings.editor.notInstalled", { editor: o.label })}
            </option>
          ))}
          <option value="Custom">
            {editor?.kind === "Custom"
              ? t("settings.editor.other", { path: editor.path })
              : t("settings.editor.otherProgram")}
          </option>
        </select>
        {editor?.kind === "Custom" && (
          <button type="button" className="secondary" onClick={() => void chooseCustom()}>
            {t("settings.editor.change")}
          </button>
        )}
      </span>
    </label>
  );
}
