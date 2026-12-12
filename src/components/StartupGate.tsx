import { useEffect, type ReactNode } from "react";
import type { GitVersion } from "../bindings";
import { useAppStore } from "../stores/appStore";
import { useSettingsStore } from "../stores/settingsStore";
import { ErrorDetails } from "./ErrorDetails";
import { useT } from "../i18n";

const formatVersion = (v: GitVersion) => `${v.major}.${v.minor}.${v.patch}`;

/** Blocks the app until a supported git is found (spec §5.1). */
export function StartupGate({ children }: { children: ReactNode }) {
  const gitCheck = useAppStore((s) => s.gitCheck);
  const runGitCheck = useAppStore((s) => s.runGitCheck);

  const loadSettings = useSettingsStore((s) => s.load);
  const { t } = useT();

  useEffect(() => {
    // Settings first: they may name a different git program.
    void loadSettings().then(runGitCheck);
  }, [loadSettings, runGitCheck]);

  switch (gitCheck.phase) {
    case "checking":
      return (
        <main className="centered" aria-busy="true">
          <p>{t("startup.checkingGit")}</p>
        </main>
      );
    case "ready":
      return <>{children}</>;
    case "unsupported":
      return (
        <Blocker
          title={t("startup.gitOutdated.title")}
          message={t("startup.gitOutdated.message", {
            minimum: formatVersion(gitCheck.info.minimum),
            version: formatVersion(gitCheck.info.version),
          })}
          details={t("startup.gitOutdated.details", { path: gitCheck.info.path })}
          onRetry={() => void runGitCheck()}
        />
      );
    case "failed":
      return (
        <Blocker
          title={t("startup.gitMissing.title")}
          message={gitCheck.error.message}
          details={gitCheck.error.details}
          onRetry={() => void runGitCheck()}
        />
      );
  }
}

type BlockerProps = {
  title: string;
  message: string;
  details: string | null;
  onRetry: () => void;
};

function Blocker({ title, message, details, onRetry }: BlockerProps) {
  const { t } = useT();
  return (
    <main className="centered">
      <div className="blocker" role="alert">
        <h1>{title}</h1>
        <p>{message}</p>
        <ErrorDetails details={details} />
        <button type="button" onClick={onRetry}>
          {t("common.tryAgain")}
        </button>
        <UseDefaultGit onDone={onRetry} />
      </div>
    </main>
  );
}

/** Escape hatch when Settings points at a git program that doesn't work. */
function UseDefaultGit({ onDone }: { onDone: () => void }) {
  const gitPath = useSettingsStore((s) => s.settings?.gitPath ?? null);
  const update = useSettingsStore((s) => s.update);
  const { t } = useT();
  if (!gitPath) return null;
  return (
    <button
      type="button"
      className="secondary"
      onClick={() => void update({ gitPath: null }).then(onDone)}
    >
      {t("startup.useDefaultGit")}
    </button>
  );
}
