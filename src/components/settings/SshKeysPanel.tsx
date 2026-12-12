import { useState } from "react";
import type { Account, AccountSshKeys, AppError, LocalSshKey } from "../../bindings";
import { addSshKey, createSshKey, getAccountSshKeys, listSshKeys } from "../../api/sshKeys";
import { useAsyncEffect } from "../../hooks/useAsyncEffect";
import { useAccountStore } from "../../stores/accountStore";
import { SignInForm } from "../accounts/SignInForm";
import { InlineError } from "../InlineError";
import { useT } from "../../i18n";

/** What each signed-in account allows, by account id. */
type AccessMap = Record<string, AccountSshKeys | AppError>;

/**
 * Settings → SSH keys (spec §6.3): the keys in `.ssh`, creating `id_ed25519`, and adding a key
 * to a Forgejo account. "Add" only appears once Rust has confirmed the account's token may
 * add keys; otherwise the panel explains how to get a token that can.
 */
export function SshKeysPanel() {
  const accounts = useAccountStore((s) => s.accounts);
  const loadAccounts = useAccountStore((s) => s.load);
  const [keys, setKeys] = useState<LocalSshKey[] | null>(null);
  const [access, setAccess] = useState<AccessMap>({});
  const [error, setError] = useState<AppError | null>(null);
  const [creating, setCreating] = useState(false);
  const [updating, setUpdating] = useState<Account | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const { t, tx } = useT();

  useAsyncEffect(async () => {
    await loadAccounts();
  }, [loadAccounts]);

  useAsyncEffect(
    async (live) => {
      const listed = await listSshKeys();
      if (!live()) return;
      if (listed.status === "error") setError(listed.error);
      else setKeys(listed.data);
    },
    [reload],
  );

  useAsyncEffect(
    async (live) => {
      const usable = accounts.filter((a) => !a.needsSignIn);
      const results = await Promise.all(usable.map((a) => getAccountSshKeys(a.id)));
      if (!live()) return;
      const next: AccessMap = {};
      usable.forEach((a, i) => {
        const res = results[i];
        if (res) next[a.id] = res.status === "ok" ? res.data : res.error;
      });
      setAccess(next);
    },
    [accounts, reload],
  );

  const refresh = () => setReload((n) => n + 1);

  const add = async (account: Account, key: LocalSshKey) => {
    setBusy(`${account.id}/${key.fileName}`);
    setError(null);
    const title = key.comment.trim() || key.fileName.replace(/\.pub$/, "");
    const res = await addSshKey(account.id, key.fileName, title);
    setBusy(null);
    if (res.status === "error") setError(res.error);
    refresh();
  };

  if (updating) {
    const scopes = Object.values(access).find((a) => "requiredScopes" in a)?.requiredScopes;
    return (
      <>
        <p>
          {tx("sshKeysPanel.updateTokenIntro", { server: <strong>{updating.baseUrl}</strong> })}
        </p>
        <SignInForm
          initialServer={updating.baseUrl}
          {...(scopes && { scopes })}
          onSignedIn={() => {
            setUpdating(null);
            void loadAccounts();
          }}
          onCancel={() => setUpdating(null)}
        />
      </>
    );
  }

  if (creating) {
    return (
      <CreateKeyForm
        onCreated={() => {
          setCreating(false);
          refresh();
        }}
        onCancel={() => setCreating(false)}
      />
    );
  }

  const hasDefaultKey = keys?.some((k) => k.fileName === "id_ed25519.pub") ?? false;
  const forgejo = accounts.filter((a) => !a.needsSignIn);

  return (
    <div className="form">
      <p>{tx("sshKeysPanel.intro", { folder: <code>.ssh</code> })}</p>
      {keys === null ? (
        !error && <p className="muted">{t("sshKeysPanel.looking")}</p>
      ) : keys.length === 0 ? (
        <p className="muted">{t("sshKeysPanel.none")}</p>
      ) : (
        <ul className="account-list">
          {keys.map((k) => (
            <li key={k.fileName} className="account-row">
              <div>
                <strong>{k.fileName}</strong>
                {k.comment && <span className="muted"> ({k.comment})</span>}
                <div className="muted ssh-fingerprint">{k.fingerprint}</div>
              </div>
              <div className="ssh-key-accounts">
                {forgejo.map((a) => (
                  <KeyStatus
                    key={a.id}
                    account={a}
                    sshKey={k}
                    access={access[a.id]}
                    busy={busy === `${a.id}/${k.fileName}`}
                    onAdd={() => void add(a, k)}
                  />
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
      {forgejo.map((a) => {
        const status = access[a.id];
        if (!status) return null;
        if ("message" in status) return <InlineError key={a.id} error={status} />;
        if (status.canAdd) return null;
        return (
          <p key={a.id} className="muted">
            {tx("sshKeysPanel.noPermission", {
              server: a.baseUrl,
              update: (
                <button type="button" className="link" onClick={() => setUpdating(a)}>
                  {t("sshKeysPanel.updateToken")}
                </button>
              ),
            })}
          </p>
        );
      })}
      <InlineError error={error} />
      {!hasDefaultKey && keys !== null && (
        <div className="dialog-actions">
          <button type="button" onClick={() => setCreating(true)}>
            {t("sshKeysPanel.createKeyEllipsis")}
          </button>
        </div>
      )}
    </div>
  );
}

type StatusProps = {
  account: Account;
  sshKey: LocalSshKey;
  access: AccountSshKeys | AppError | undefined;
  busy: boolean;
  onAdd: () => void;
};

/** Whether one key is on one account, with "Add" when the account's token allows it. */
function KeyStatus({ account, sshKey, access, busy, onAdd }: StatusProps) {
  const { t } = useT();
  const host = new URL(account.baseUrl).host;
  if (!access || "message" in access) return null;
  if (access.fingerprints.includes(sshKey.fingerprint)) {
    return <span className="muted">{t("sshKeysPanel.addedTo", { host })}</span>;
  }
  if (!access.canAdd) return null;
  return (
    <button type="button" className="secondary" disabled={busy} onClick={onAdd}>
      {busy ? t("sshKeysPanel.adding") : t("sshKeysPanel.addTo", { host })}
    </button>
  );
}

/** Creates `.ssh/id_ed25519`, optionally protected by a passphrase. */
function CreateKeyForm({ onCreated, onCancel }: { onCreated: () => void; onCancel: () => void }) {
  const [name, setName] = useState("");
  const [passphrase, setPassphrase] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AppError | null>(null);
  const mismatch = passphrase !== confirm;
  const { t } = useT();

  const submit = async () => {
    setBusy(true);
    setError(null);
    const res = await createSshKey(name, passphrase || null);
    setBusy(false);
    if (res.status === "error") setError(res.error);
    else onCreated();
  };

  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        if (!mismatch) void submit();
      }}
    >
      <label>
        {t("sshKeysPanel.name")}
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t("sshKeysPanel.namePlaceholder")}
          autoFocus
        />
      </label>
      <p className="muted">{t("sshKeysPanel.nameHelp")}</p>
      <label>
        {t("sshKeysPanel.passphrase")}
        <input
          type="password"
          value={passphrase}
          onChange={(e) => setPassphrase(e.target.value)}
          autoComplete="new-password"
        />
      </label>
      <label>
        {t("sshKeysPanel.confirmPassphrase")}
        <input
          type="password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          autoComplete="new-password"
        />
      </label>
      <p className={mismatch && confirm ? "form-error" : "muted"}>
        {mismatch && confirm ? t("sshKeysPanel.mismatch") : t("sshKeysPanel.passphraseHelp")}
      </p>
      <InlineError error={error} />
      <div className="dialog-actions">
        <button type="button" className="secondary" onClick={onCancel}>
          {t("common.cancel")}
        </button>
        <button type="submit" disabled={busy || mismatch}>
          {busy ? t("sshKeysPanel.creating") : t("sshKeysPanel.createKey")}
        </button>
      </div>
    </form>
  );
}
