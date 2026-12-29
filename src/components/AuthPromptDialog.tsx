import { useState } from "react";
import type { AuthPromptRequested } from "../bindings";
import { answerAuthPrompt, onAuthPrompt, onRememberFailed } from "../api/sync";
import { useCloneStore } from "../stores/cloneStore";
import { useSyncStore } from "../stores/syncStore";
import { useUiStore } from "../stores/uiStore";
import { Modal } from "./Modal";
import { useTauriEvent } from "../hooks/useTauriEvent";
import { useT } from "../i18n";

/**
 * Sign-in prompts from git (via the askpass trampoline). One dialog covers git's separate
 * username and password prompts. Secrets live only in this component's state until sent.
 */
export function AuthPromptDialog() {
  const [queue, setQueue] = useState<AuthPromptRequested[]>([]);

  // Prompts for an operation that has finished or been cancelled are stale.
  const syncOp = useSyncStore((s) => s.running?.opId);
  const cloneOp = useCloneStore((s) => s.running?.opId);
  const isRunning = (opId: string) => opId === syncOp || opId === cloneOp;

  // Drop stale prompts as new ones arrive, so the queue can't grow over a long session.
  useTauriEvent(onAuthPrompt, (p) => setQueue((q) => [...q.filter((o) => isRunning(o.opId)), p]));
  useTauriEvent(onRememberFailed, (f) => useUiStore.getState().showError(f.error));
  const current = queue.find((p) => isRunning(p.opId)) ?? null;
  const done = () => setQueue((q) => q.filter((p) => p !== current && isRunning(p.opId)));
  if (!current) return null;
  return current.kind.type === "HostKey" ? (
    <HostKeyForm key={current.promptId} prompt={current} onDone={done} />
  ) : (
    <PromptForm key={current.promptId} prompt={current} onDone={done} />
  );
}

/**
 * OpenSSH hasn't seen this server before. Accepting lets OpenSSH record the key in
 * known_hosts itself; cancelling stops the operation. Never accepted automatically.
 */
function HostKeyForm({ prompt, onDone }: { prompt: AuthPromptRequested; onDone: () => void }) {
  const { kind } = prompt;
  const { t } = useT();
  if (kind.type !== "HostKey") return null;
  const finish = (trust: boolean) => {
    // Rust turns any answer into OpenSSH's "yes"; null cancels.
    void answerAuthPrompt(
      prompt.promptId,
      trust ? { username: null, secret: "", remember: false } : null,
    );
    onDone();
  };
  return (
    <Modal
      open
      title={t("authPromptDialog.hostKeyTitle", { host: kind.host })}
      onClose={() => finish(false)}
    >
      <div className="form">
        <p>{t("authPromptDialog.hostKeyIntro")}</p>
        <p className="fingerprint">
          <span className="muted">{kind.key_type}</span> <code>{kind.fingerprint}</code>
        </p>
        <p className="muted">{t("authPromptDialog.hostKeyMismatch")}</p>
        <div className="dialog-actions">
          <button type="button" className="secondary" onClick={() => finish(false)} autoFocus>
            {t("common.cancel")}
          </button>
          <button type="button" onClick={() => finish(true)}>
            {t("authPromptDialog.trustAndConnect")}
          </button>
        </div>
      </div>
    </Modal>
  );
}

function PromptForm({ prompt, onDone }: { prompt: AuthPromptRequested; onDone: () => void }) {
  const { kind } = prompt;
  const { t, tx } = useT();
  const [username, setUsername] = useState(kind.type === "Password" ? kind.username : "");
  const [secret, setSecret] = useState("");
  const [remember, setRemember] = useState(false);
  // Git's own free-form questions aren't worth keeping.
  const canRemember = kind.type !== "Other";

  const finish = (send: boolean) => {
    const answer = send
      ? {
          username: kind.type === "Credentials" ? username : null,
          secret,
          remember: canRemember && remember,
        }
      : null;
    void answerAuthPrompt(prompt.promptId, answer);
    setSecret("");
    onDone();
  };

  const title =
    kind.type === "Other"
      ? t("authPromptDialog.otherTitle")
      : kind.type === "Passphrase"
        ? t("authPromptDialog.passphraseTitle")
        : t("authPromptDialog.signInTitle", { host: kind.host });
  const canSubmit = secret !== "" && (kind.type !== "Credentials" || username.trim() !== "");

  return (
    <Modal open title={title} onClose={() => finish(false)}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          if (canSubmit) finish(true);
        }}
      >
        {kind.type === "Other" ? (
          <p>
            <code>{kind.prompt}</code>
          </p>
        ) : kind.type === "Passphrase" ? (
          <>
            <p>{tx("authPromptDialog.passphraseIntro", { key: <code>{kind.key}</code> })}</p>
            {kind.retry && (
              <p className="form-error" role="alert">
                {t("authPromptDialog.passphraseRetry")}
              </p>
            )}
          </>
        ) : (
          <p>{t("authPromptDialog.credentialsIntro")}</p>
        )}
        {kind.type === "Credentials" && (
          <label>
            {t("authPromptDialog.username")}
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              autoFocus
            />
          </label>
        )}
        {kind.type === "Password" && (
          <p className="muted">
            {tx("authPromptDialog.signingInAs", { user: <strong>{kind.username}</strong> })}
          </p>
        )}
        <label>
          {kind.type === "Other"
            ? t("authPromptDialog.answer")
            : kind.type === "Passphrase"
              ? t("authPromptDialog.passphrase")
              : t("authPromptDialog.passwordOrToken")}
          <input
            type="password"
            value={secret}
            onChange={(e) => setSecret(e.target.value)}
            autoComplete="current-password"
            autoFocus={kind.type !== "Credentials"}
          />
        </label>
        {canRemember && (
          <>
            <label className="radio">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
              />
              {kind.type === "Passphrase"
                ? t("authPromptDialog.rememberPassphrase")
                : t("authPromptDialog.rememberPassword")}
            </label>
            {remember && <p className="muted">{t("authPromptDialog.rememberNote")}</p>}
          </>
        )}
        <div className="dialog-actions">
          <button type="button" className="secondary" onClick={() => finish(false)}>
            {t("common.cancel")}
          </button>
          <button type="submit" disabled={!canSubmit}>
            {kind.type === "Passphrase"
              ? t("authPromptDialog.unlock")
              : t("authPromptDialog.signIn")}
          </button>
        </div>
      </form>
    </Modal>
  );
}
