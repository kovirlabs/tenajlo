import { useEffect, useState } from "react";
import type { Account, RemoteRepository } from "../../bindings";
import { useCloneStore } from "../../stores/cloneStore";
import { useUiStore } from "../../stores/uiStore";
import { InlineError } from "../InlineError";
import { useT } from "../../i18n";

type Props = {
  accounts: Account[];
  /** `fullName` of the selected repository. */
  selected: string | null;
  onSelect: (repo: RemoteRepository) => void;
};

/** "Your Forgejo repositories" tab: pick a repository from a signed-in account. */
export function ForgejoRepoList({ accounts, selected, onSelect }: Props) {
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [filter, setFilter] = useState("");
  const account = accounts.find((a) => a.id === accountId) ?? accounts[0] ?? null;
  const list = useCloneStore((s) => (account ? s.lists[account.id] : undefined));
  const loading = useCloneStore((s) => account !== null && s.loadingAccount === account.id);
  const error = useCloneStore((s) => s.listError);
  const loadRepos = useCloneStore((s) => s.loadRepos);
  const { t } = useT();

  useEffect(() => {
    if (account && !account.needsSignIn) void loadRepos(account.id);
  }, [account, loadRepos]);

  if (!account) {
    return (
      <div className="clone-empty">
        <p>{t("forgejoRepoList.signInIntro")}</p>
        <button type="button" onClick={() => useUiStore.getState().openSettings("accounts")}>
          {t("forgejoRepoList.signIn")}
        </button>
      </div>
    );
  }

  if (account.needsSignIn) {
    return (
      <div className="clone-empty">
        <p>{t("forgejoRepoList.signInStopped", { server: account.baseUrl })}</p>
        <button type="button" onClick={() => useUiStore.getState().signInAgain(account.id)}>
          {t("forgejoRepoList.signInAgain")}
        </button>
      </div>
    );
  }

  const needle = filter.trim().toLowerCase();
  const repos = (list?.repos ?? []).filter((r) => r.fullName.toLowerCase().includes(needle));

  return (
    <div className="form">
      <div className="clone-list-controls">
        {accounts.length > 1 && (
          <select
            aria-label={t("forgejoRepoList.account")}
            value={account.id}
            onChange={(e) => setAccountId(e.target.value)}
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {t("forgejoRepoList.accountOption", { login: a.login, server: a.baseUrl })}
              </option>
            ))}
          </select>
        )}
        <input
          className="clone-filter"
          placeholder={t("forgejoRepoList.filter")}
          aria-label={t("forgejoRepoList.filterLabel")}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          autoFocus
        />
        <button
          type="button"
          className="secondary"
          disabled={loading}
          onClick={() => void loadRepos(account.id, true)}
        >
          {t("common.refresh")}
        </button>
      </div>
      <InlineError error={error} />
      <ul className="clone-repo-list" role="listbox" aria-label={t("forgejoRepoList.repositories")}>
        {loading && !list && <li className="muted picker-empty">{t("forgejoRepoList.loading")}</li>}
        {list && repos.length === 0 && (
          <li className="muted picker-empty">{t("forgejoRepoList.empty")}</li>
        )}
        {repos.map((r) => (
          <li key={r.fullName} role="option" aria-selected={r.fullName === selected}>
            <button
              type="button"
              className={r.fullName === selected ? "picker-item current" : "picker-item"}
              onClick={() => onSelect(r)}
            >
              <span>
                {r.owner}/<strong>{r.name}</strong>
                {r.private && <span className="badge">{t("forgejoRepoList.private")}</span>}
                {r.archived && <span className="badge">{t("forgejoRepoList.archived")}</span>}
              </span>
              {r.description && <span className="muted clone-repo-desc">{r.description}</span>}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
