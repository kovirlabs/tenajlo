import { useState } from "react";
import type { Account, AppError, ServerInfo } from "../../bindings";
import { checkServer, openTokenSettings, signIn } from "../../api/accounts";
import { InlineError } from "../InlineError";
import { useAsyncEffect } from "../../hooks/useAsyncEffect";
import { useT } from "../../i18n";

type Props = {
  /** Known server (signing in again): skips straight to checking it. */
  initialServer?: string;
  onSignedIn: (account: Account) => void;
  onCancel: () => void;
  /** Label of the first step's cancel button (the welcome screen says "Skip"). */
  cancelLabel?: string;
  /** Token permissions to ask for, when a feature needs more than the server's usual list. */
  scopes?: string[];
};

/** Two-step Forgejo sign-in (spec §6.4): server address, then a personal access token. */
export function SignInForm({ initialServer, onSignedIn, onCancel, cancelLabel, scopes }: Props) {
  const [server, setServer] = useState(initialServer ?? "");
  const [info, setInfo] = useState<ServerInfo | null>(null);
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(Boolean(initialServer));
  const [error, setError] = useState<AppError | null>(null);
  const { t, tx } = useT();

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    await work();
    setBusy(false);
  };

  const check = () =>
    run(async () => {
      const res = await checkServer(server);
      if (res.status === "error") return setError(res.error);
      setInfo(res.data);
    });

  useAsyncEffect(
    async (live) => {
      if (!initialServer) return;
      const res = await checkServer(initialServer);
      if (!live()) return;
      setBusy(false);
      if (res.status === "error") setError(res.error);
      else setInfo(res.data);
    },
    [initialServer],
  );

  const submit = (srv: ServerInfo) =>
    run(async () => {
      const res = await signIn(srv.baseUrl, token);
      if (res.status === "error") return setError(res.error);
      onSignedIn(res.data);
    });

  const errorBox = <InlineError error={error} />;

  if (!info) {
    return (
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          if (server.trim()) void check();
        }}
      >
        <label>
          {t("signInForm.serverAddress")}
          <input
            value={server}
            onChange={(e) => setServer(e.target.value)}
            placeholder={t("signInForm.serverPlaceholder")}
            autoFocus
            spellCheck={false}
          />
        </label>
        {errorBox}
        <div className="dialog-actions">
          <button type="button" className="secondary" onClick={onCancel}>
            {cancelLabel ?? t("common.cancel")}
          </button>
          <button type="submit" disabled={!server.trim() || busy}>
            {busy ? t("signInForm.checking") : t("signInForm.continue")}
          </button>
        </div>
      </form>
    );
  }

  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        if (token.trim()) void submit(info);
      }}
    >
      <p>
        {tx("signInForm.createToken", { server: <strong>{info.baseUrl}</strong> })}{" "}
        <button
          type="button"
          className="link"
          onClick={() => {
            void openTokenSettings(info.baseUrl).then((r) => {
              if (r.status === "error") setError(r.error);
            });
          }}
        >
          {t("signInForm.openTokenSettings")}
        </button>
      </p>
      <p className="muted">
        {tx("signInForm.permissions", {
          scopes: (scopes ?? info.requiredScopes).map((s, i) => (
            <span key={s}>
              {i > 0 && ", "}
              <code className="nowrap">{s}</code>
            </span>
          )),
        })}
      </p>
      <label>
        {t("signInForm.accessToken")}
        <input
          type="password"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          autoComplete="off"
          spellCheck={false}
          autoFocus
        />
      </label>
      {errorBox}
      <div className="dialog-actions">
        <button
          type="button"
          className="secondary"
          onClick={() => {
            setInfo(null);
            setToken("");
            setError(null);
          }}
        >
          {t("common.back")}
        </button>
        <button type="submit" disabled={!token.trim() || busy}>
          {busy ? t("signInForm.signingIn") : t("signInForm.signIn")}
        </button>
      </div>
    </form>
  );
}
