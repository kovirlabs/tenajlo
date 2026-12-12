import { useEffect, useRef, useState } from "react";
import type { Account, AppError, PublishOptions, Repository } from "../bindings";
import { getPublishOptions, publishRepository } from "../api/publish";
import { useAsyncEffect } from "../hooks/useAsyncEffect";
import { useDialog } from "../hooks/useDialog";
import { useAccountStore } from "../stores/accountStore";
import { refreshRepo } from "../stores/refreshRepo";
import { useSelectedRepository } from "../stores/repoStore";
import { useSyncStore } from "../stores/syncStore";
import { useUiStore } from "../stores/uiStore";
import { SignInForm } from "./accounts/SignInForm";
import { InlineError } from "./InlineError";
import { Modal } from "./Modal";
import { useT } from "../i18n";

/**
 * "Publish repository" (spec §8.1, v1.2): create the repository on Forgejo for a local one
 * with no remote, then push the current branch with the normal sync.
 */
export function PublishRepositoryDialog() {
  const { open, close } = useDialog("publishRepository");
  const repo = useSelectedRepository();
  const { t } = useT();
  return (
    <Modal open={open} title={t("publishRepositoryDialog.title")} onClose={close}>
      {repo && <PublishBody repo={repo} onClose={close} />}
    </Modal>
  );
}

/** Mounted only while the dialog is open, so its state resets on close. */
function PublishBody({ repo, onClose }: { repo: Repository; onClose: () => void }) {
  const allAccounts = useAccountStore((s) => s.accounts);
  const loadAccounts = useAccountStore((s) => s.load);
  const accounts = allAccounts.filter((a) => !a.needsSignIn);
  const [accountId, setAccountId] = useState<string | null>(null);
  const account = accounts.find((a) => a.id === accountId) ?? accounts[0];
  const [options, setOptions] = useState<PublishOptions | AppError | null>(null);
  const [updating, setUpdating] = useState<Account | null>(null);
  const [reload, setReload] = useState(0);
  const { t, tx } = useT();

  useAsyncEffect(async () => {
    await loadAccounts();
  }, [loadAccounts]);

  useAsyncEffect(
    async (live) => {
      setOptions(null);
      if (!account) return;
      const res = await getPublishOptions(account.id);
      if (live()) setOptions(res.status === "ok" ? res.data : res.error);
    },
    [account?.id, reload],
  );

  if (updating) {
    const scopes = options && "requiredScopes" in options ? options.requiredScopes : undefined;
    return (
      <>
        <p>
          {tx("publishRepositoryDialog.newTokenIntro", {
            server: <strong>{updating.baseUrl}</strong>,
          })}
        </p>
        <SignInForm
          initialServer={updating.baseUrl}
          {...(scopes && { scopes })}
          onSignedIn={() => {
            setUpdating(null);
            void loadAccounts();
            setReload((n) => n + 1);
          }}
          onCancel={() => setUpdating(null)}
        />
      </>
    );
  }

  if (!account) {
    return (
      <div className="form">
        <p>{t("publishRepositoryDialog.signInIntro")}</p>
        <div className="dialog-actions">
          <button type="button" className="secondary" onClick={onClose}>
            {t("common.cancel")}
          </button>
          <button type="button" onClick={() => useUiStore.getState().openSettings("accounts")}>
            {t("publishRepositoryDialog.signIn")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="form">
      {accounts.length > 1 && (
        <label>
          {t("publishRepositoryDialog.server")}
          <select value={account.id} onChange={(e) => setAccountId(e.target.value)}>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.baseUrl}
              </option>
            ))}
          </select>
        </label>
      )}
      {options === null ? (
        <p className="muted">{t("publishRepositoryDialog.checking")}</p>
      ) : "message" in options ? (
        <InlineError error={options} />
      ) : (
        <PublishForm
          key={options.accountId}
          repo={repo}
          options={options}
          onUpdateToken={() => setUpdating(account)}
          onClose={onClose}
        />
      )}
    </div>
  );
}

/** The folder name as a Forgejo repository name: letters, digits, `-`, `_` and `.` only
 *  (e.g. "My Project" → "My-Project"), without a `.git` ending. The user can still edit it. */
export function suggestedName(folder: string): string {
  return folder
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/\.git$/i, "")
    .replace(/^[-.]+|[-.]+$/g, "")
    .slice(0, 100);
}

type FormProps = {
  repo: Repository;
  options: PublishOptions;
  onUpdateToken: () => void;
  onClose: () => void;
};

/** Owner, name and visibility, once Rust has said where the token may create repositories. */
function PublishForm({ repo, options, onUpdateToken, onClose }: FormProps) {
  const owners = [...(options.userAllowed ? [""] : []), ...options.organizations];
  const [owner, setOwner] = useState(owners[0] ?? "");
  const [name, setName] = useState(() => suggestedName(repo.name));
  const [description, setDescription] = useState("");
  const [isPrivate, setIsPrivate] = useState(true);
  const [ssh, setSsh] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AppError | null>(null);
  const { t, tx } = useT();
  // Closing with Escape while publishing unmounts the form; its result must still be seen.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  if (owners.length === 0) {
    return (
      <>
        <p>
          {tx("publishRepositoryDialog.tokenCantCreate", {
            update: (
              <button type="button" className="link" onClick={onUpdateToken}>
                {t("publishRepositoryDialog.updateTheTokenStart")}
              </button>
            ),
          })}
        </p>
        <div className="dialog-actions">
          <button type="button" className="secondary" onClick={onClose}>
            {t("common.cancel")}
          </button>
        </div>
      </>
    );
  }

  const publish = async () => {
    setBusy(true);
    setError(null);
    const res = await publishRepository({
      repoId: repo.id,
      accountId: options.accountId,
      organization: owner || null,
      name,
      description,
      isPrivate,
      ssh,
    });
    if (res.status === "error") {
      if (!mounted.current) return useUiStore.getState().showError(res.error);
      setBusy(false);
      return setError(res.error);
    }
    setBusy(false);
    onClose();
    // The repository now has `origin`; pushing the branch shows progress in the toolbar.
    await refreshRepo(repo.id);
    await useSyncStore.getState().run("Publish");
  };

  const ready = name.trim() !== "" && !busy;
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) void publish();
      }}
    >
      <label>
        {t("publishRepositoryDialog.owner")}
        <select value={owner} onChange={(e) => setOwner(e.target.value)}>
          {owners.map((o) => (
            <option key={o} value={o}>
              {o || t("publishRepositoryDialog.ownerYou", { login: options.login })}
            </option>
          ))}
        </select>
      </label>
      {options.organizationsNeedToken && (
        <p className="muted">
          {tx("publishRepositoryDialog.organizationNeedsToken", {
            update: (
              <button type="button" className="link" onClick={onUpdateToken}>
                {t("publishRepositoryDialog.updateTheToken")}
              </button>
            ),
          })}
        </p>
      )}
      <label>
        {t("publishRepositoryDialog.name")}
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoFocus
          spellCheck={false}
        />
      </label>
      <label>
        {t("publishRepositoryDialog.description")}
        <input value={description} onChange={(e) => setDescription(e.target.value)} />
      </label>
      <label className="radio">
        <input
          type="checkbox"
          checked={isPrivate}
          onChange={(e) => setIsPrivate(e.target.checked)}
        />
        {t("publishRepositoryDialog.keepPrivate")}
      </label>
      <fieldset className="clone-protocol">
        <legend>{t("publishRepositoryDialog.connectWith")}</legend>
        <label>
          <input type="radio" name="protocol" checked={!ssh} onChange={() => setSsh(false)} />
          {t("publishRepositoryDialog.https")}
        </label>
        <label>
          <input type="radio" name="protocol" checked={ssh} onChange={() => setSsh(true)} />
          {t("publishRepositoryDialog.ssh")}
        </label>
      </fieldset>
      <p className="muted">{t("publishRepositoryDialog.explainer")}</p>
      <InlineError error={error} />
      <div className="dialog-actions">
        <button type="button" className="secondary" onClick={onClose} disabled={busy}>
          {t("common.cancel")}
        </button>
        <button type="submit" disabled={!ready}>
          {busy ? t("publishRepositoryDialog.creating") : t("publishRepositoryDialog.title")}
        </button>
      </div>
    </form>
  );
}
