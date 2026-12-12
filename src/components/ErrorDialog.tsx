import type { AppError } from "../bindings";
import { useSyncStore } from "../stores/syncStore";
import { useUiStore } from "../stores/uiStore";
import { ErrorDetails } from "./ErrorDetails";
import { Modal } from "./Modal";
import { t, useT } from "../i18n";

/** A title that says what happened; "Something went wrong" only for real failures. */
export function errorTitle(error: AppError | null): string {
  if (error?.gitKind === "PushRejected") return t("errorDialog.pushRejected");
  if (error?.gitKind === "PullDiverged") return t("errorDialog.pullDiverged");
  if (error?.gitKind === "LfsFileLocked") return t("errorDialog.lfsFileLocked");
  if (error?.gitKind === "LfsAlreadyLocked") return t("errorDialog.lfsAlreadyLocked");
  if (error?.gitKind === "LfsLockNotYours") return t("errorDialog.lfsLockNotYours");
  if (error?.kind === "SignInRequired") return t("errorDialog.signInRequired");
  if (error?.kind === "InvalidInput") return t("errorDialog.invalidInput");
  return t("errorDialog.generic");
}

/** Modal for command errors: plain message first, raw output behind "Details" (spec §8.2). */
export function ErrorDialog() {
  const error = useUiStore((s) => s.error);
  const dismiss = useUiStore((s) => s.dismissError);
  const signInAgain = useUiStore((s) => s.signInAgain);
  const reauthId = error?.kind === "SignInRequired" ? error.accountId : null;
  const canMerge = error?.gitKind === "PullDiverged";
  const canPull = error?.gitKind === "PushRejected";
  // Re-render on a language change; errorTitle reads the current language.
  const { t } = useT();
  return (
    <Modal open={error !== null} title={errorTitle(error)} onClose={dismiss}>
      {error && (
        <>
          <p>{error.message}</p>
          <ErrorDetails details={error.details} />
          <div className="dialog-actions">
            {reauthId ? (
              <>
                <button type="button" className="secondary" onClick={dismiss}>
                  {t("errorDialog.notNow")}
                </button>
                <button type="button" onClick={() => signInAgain(reauthId)} autoFocus>
                  {t("errorDialog.signInAgain")}
                </button>
              </>
            ) : canMerge ? (
              <>
                <button type="button" className="secondary" onClick={dismiss}>
                  {t("errorDialog.notNow")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    dismiss();
                    void useSyncStore.getState().run("PullMerge");
                  }}
                  autoFocus
                >
                  {t("errorDialog.mergeServerChanges")}
                </button>
              </>
            ) : canPull ? (
              <>
                <button type="button" className="secondary" onClick={dismiss}>
                  {t("errorDialog.notNow")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    dismiss();
                    void useSyncStore.getState().run("Pull");
                  }}
                  autoFocus
                >
                  {t("errorDialog.getServerCommits")}
                </button>
              </>
            ) : (
              <button type="button" onClick={dismiss} autoFocus>
                {t("common.ok")}
              </button>
            )}
          </div>
        </>
      )}
    </Modal>
  );
}
