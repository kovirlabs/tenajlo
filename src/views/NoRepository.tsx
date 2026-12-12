import { useAccountStore } from "../stores/accountStore";
import { useRepoStore } from "../stores/repoStore";
import { useUiStore } from "../stores/uiStore";
import { useT } from "../i18n";

export function NoRepository() {
  const addLocal = useRepoStore((s) => s.addLocal);
  const signedIn = useAccountStore((s) => s.accounts.length > 0);
  const { t } = useT();
  return (
    <main className="centered">
      <div className="empty">
        <h1>{t("noRepository.title")}</h1>
        <p>{t("noRepository.message")}</p>
        <div className="empty-actions">
          <button type="button" onClick={() => useUiStore.getState().openDialog("clone")}>
            {t("noRepository.clone")}
          </button>
          <button type="button" className="secondary" onClick={() => void addLocal()}>
            {t("noRepository.addLocal")}
          </button>
          <button
            type="button"
            className="secondary"
            onClick={() => useUiStore.getState().openDialog("newRepository")}
          >
            {t("noRepository.create")}
          </button>
          {!signedIn && (
            <button
              type="button"
              className="secondary"
              onClick={() => useUiStore.getState().openSettings("accounts")}
            >
              {t("noRepository.signIn")}
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
