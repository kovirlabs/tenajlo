import { useEffect, useState } from "react";
import type { AppError, RemoteRepository } from "../../bindings";
import { chooseCloneFolder, suggestClonePath } from "../../api/clone";
import { onProgress } from "../../api/sync";
import { useAccountStore } from "../../stores/accountStore";
import { useCloneStore } from "../../stores/cloneStore";
import { useRepoStore } from "../../stores/repoStore";
import { InlineError } from "../InlineError";
import { Modal } from "../Modal";
import { ForgejoRepoList } from "./ForgejoRepoList";
import { useAsyncEffect } from "../../hooks/useAsyncEffect";
import { useDialog } from "../../hooks/useDialog";
import { useTauriEvent } from "../../hooks/useTauriEvent";
import { formatProgress } from "../../lib/progress";
import { useT, type MessageKey } from "../../i18n";

type Tab = "forgejo" | "url";
type Protocol = "https" | "ssh";

const TABS: [Tab, MessageKey][] = [
  ["forgejo", "cloneDialog.forgejoTab"],
  ["url", "cloneDialog.urlTab"],
];

/** Clone dialog (spec §8.1): pick a Forgejo repository or paste a URL, then a local folder. */
export function CloneDialog() {
  const dialog = useDialog("clone");
  // A new Open in Tenajlo link starts the dialog over with its address.
  const linkSeq = useCloneStore((s) => s.linkSeq);
  const { t } = useT();
  const close = () => {
    // Closing (e.g. Escape) while cloning stops the clone.
    useCloneStore.getState().cancel();
    dialog.close();
  };
  return (
    <Modal open={dialog.open} title={t("cloneDialog.title")} onClose={close}>
      <CloneBody key={linkSeq} onClose={close} />
    </Modal>
  );
}

/** Mounted only while the dialog is open, so its state resets on close. */
function CloneBody({ onClose }: { onClose: () => void }) {
  const accounts = useAccountStore((s) => s.accounts);
  const loadAccounts = useAccountStore((s) => s.load);
  const running = useCloneStore((s) => s.running);
  // Opened by an Open in Tenajlo link (spec §8.3): start on the URL tab with its address.
  const [linkUrl] = useState(() => useCloneStore.getState().linkUrl);
  const [tab, setTab] = useState<Tab>(linkUrl ? "url" : "forgejo");
  const [picked, setPicked] = useState<RemoteRepository | null>(null);
  const [protocol, setProtocol] = useState<Protocol>("https");
  const [typedUrl, setTypedUrl] = useState(linkUrl ?? "");
  const [path, setPath] = useState("");
  const [pathChosen, setPathChosen] = useState(false);
  const [error, setError] = useState<AppError | null>(null);
  const pickedUrl = picked ? (protocol === "ssh" ? picked.sshUrl : picked.cloneUrl) : "";
  const url = (tab === "forgejo" ? pickedUrl : typedUrl).trim();
  const { t } = useT();

  useEffect(() => {
    void loadAccounts();
  }, [loadAccounts]);

  // The link is used once; opening the dialog from the menu later starts empty.
  useEffect(() => {
    if (linkUrl) useCloneStore.getState().clearLink();
  }, [linkUrl]);

  useTauriEvent(onProgress, (p) => useCloneStore.getState().onProgress(p.opId, p.progress));

  // Suggest Documents/Tenajlo/<name> until the user picks a folder themselves.
  useAsyncEffect(
    async (live) => {
      if (!url || pathChosen) return;
      const res = await suggestClonePath(url);
      if (live() && res.status === "ok") setPath(res.data);
    },
    [url, pathChosen],
  );

  const choose = async () => {
    const res = await chooseCloneFolder(url);
    if (res.status === "error") return setError(res.error);
    if (res.data) {
      setPath(res.data);
      setPathChosen(true);
    }
  };

  const clone = async () => {
    setError(null);
    const res = await useCloneStore.getState().clone(url, path.trim());
    if (res.status === "ok") {
      await useRepoStore.getState().load();
      onClose();
    } else if (res.error.kind !== "GitCancelled") {
      setError(res.error);
    }
  };

  return (
    <form
      className="form clone-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (url && path.trim() && !running) void clone();
      }}
    >
      <div role="tablist" className="tabs">
        {TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className="tab"
            disabled={running !== null}
            onClick={() => setTab(id)}
          >
            {t(label)}
          </button>
        ))}
      </div>

      {tab === "forgejo" ? (
        <>
          <ForgejoRepoList
            accounts={accounts}
            selected={picked?.fullName ?? null}
            onSelect={setPicked}
          />
          <fieldset className="clone-protocol" disabled={running !== null}>
            <legend>{t("cloneDialog.connectWith")}</legend>
            <label>
              <input
                type="radio"
                name="protocol"
                checked={protocol === "https"}
                onChange={() => setProtocol("https")}
              />
              {t("cloneDialog.https")}
            </label>
            <label>
              <input
                type="radio"
                name="protocol"
                checked={protocol === "ssh"}
                disabled={picked !== null && picked.sshUrl === ""}
                onChange={() => setProtocol("ssh")}
              />
              {t("cloneDialog.ssh")}
            </label>
          </fieldset>
        </>
      ) : (
        <label>
          {t("cloneDialog.repositoryAddress")}
          <input
            value={typedUrl}
            onChange={(e) => setTypedUrl(e.target.value)}
            placeholder={t("cloneDialog.addressPlaceholder")}
            spellCheck={false}
            autoFocus
          />
        </label>
      )}

      <label>
        {t("cloneDialog.localFolder")}
        <span className="clone-path">
          <input
            value={path}
            onChange={(e) => {
              setPath(e.target.value);
              setPathChosen(true);
            }}
            spellCheck={false}
          />
          <button type="button" className="secondary" disabled={!url} onClick={() => void choose()}>
            {t("common.choose")}
          </button>
        </span>
      </label>

      <InlineError error={error} />

      {running ? (
        <div className="clone-progress" role="status" aria-live="polite">
          <span>{formatProgress(running.progress)}</span>
          <progress
            max={100}
            value={running.progress?.percent ?? undefined}
            aria-label={t("cloneDialog.progress")}
          />
          <button
            type="button"
            className="secondary"
            onClick={() => useCloneStore.getState().cancel()}
          >
            {t("common.cancel")}
          </button>
        </div>
      ) : (
        <div className="dialog-actions">
          <button type="button" className="secondary" onClick={onClose}>
            {t("common.cancel")}
          </button>
          <button type="submit" disabled={!url || !path.trim()}>
            {t("cloneDialog.clone")}
          </button>
        </div>
      )}
    </form>
  );
}
