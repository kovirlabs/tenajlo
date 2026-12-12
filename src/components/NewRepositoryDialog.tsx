import { useState } from "react";
import type { AppError } from "../bindings";
import { createRepository, defaultRepositoryFolder } from "../api/repos";
import { chooseFolder } from "../api/settings";
import { useAsyncEffect } from "../hooks/useAsyncEffect";
import { useDialog } from "../hooks/useDialog";
import { useRepoStore } from "../stores/repoStore";
import { InlineError } from "./InlineError";
import { Modal } from "./Modal";
import { useT } from "../i18n";

/** "New repository": a new folder with `git init` on branch main (spec §8.1). */
export function NewRepositoryDialog() {
  const { open, close } = useDialog("newRepository");
  const { t } = useT();
  return (
    <Modal open={open} title={t("newRepositoryDialog.title")} onClose={close}>
      <NewRepositoryForm onClose={close} />
    </Modal>
  );
}

function NewRepositoryForm({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState("");
  const [parent, setParent] = useState("");
  const [readme, setReadme] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AppError | null>(null);
  const { t } = useT();

  useAsyncEffect(async (live) => {
    const res = await defaultRepositoryFolder();
    if (live() && res.status === "ok") setParent((current) => current || res.data);
  }, []);

  const choose = async () => {
    const folder = await chooseFolder(t("newRepositoryDialog.chooseFolderTitle"));
    if (folder) setParent(folder);
  };

  const create = async () => {
    setBusy(true);
    setError(null);
    const res = await createRepository(parent, name, readme);
    setBusy(false);
    if (res.status === "error") return setError(res.error);
    await useRepoStore.getState().load();
    onClose();
  };

  const ready = name.trim() !== "" && parent.trim() !== "" && !busy;
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) void create();
      }}
    >
      <label>
        {t("newRepositoryDialog.name")}
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t("newRepositoryDialog.namePlaceholder")}
          autoFocus
          spellCheck={false}
        />
      </label>
      <label>
        {t("newRepositoryDialog.location")}
        <span className="clone-path">
          <input value={parent} onChange={(e) => setParent(e.target.value)} spellCheck={false} />
          <button type="button" className="secondary" onClick={() => void choose()}>
            {t("common.choose")}
          </button>
        </span>
      </label>
      <label className="radio">
        <input type="checkbox" checked={readme} onChange={(e) => setReadme(e.target.checked)} />
        {t("newRepositoryDialog.addReadme")}
      </label>
      <p className="muted">{t("newRepositoryDialog.explainer")}</p>
      <InlineError error={error} />
      <div className="dialog-actions">
        <button type="button" className="secondary" onClick={onClose}>
          {t("common.cancel")}
        </button>
        <button type="submit" disabled={!ready}>
          {busy ? t("newRepositoryDialog.creating") : t("newRepositoryDialog.create")}
        </button>
      </div>
    </form>
  );
}
