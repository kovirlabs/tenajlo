import { useState } from "react";
import { getLfsStatus } from "../api/status";
import { useT } from "../i18n";
import { useChangesStore } from "../stores/changesStore";
import { useAsyncEffect } from "../hooks/useAsyncEffect";

/** Warns when a repository stores large files with Git LFS but git-lfs is missing. */
export function LfsBanner({ repoId }: { repoId: string }) {
  const { t, tx } = useT();
  const [missing, setMissing] = useState(false);
  // Re-check when the branch tip moves (a pull or switch can add .gitattributes).
  const tip = useChangesStore((s) => (s.repoId === repoId ? s.status?.branch.tip : undefined));

  useAsyncEffect(
    async (live) => {
      const res = await getLfsStatus(repoId);
      if (live()) setMissing(res.status === "ok" && res.data.used && !res.data.installed);
    },
    // `tip` re-checks after commits and pulls, which may add .gitattributes.
    [repoId, tip],
  );

  if (!missing) return null;
  return (
    <section className="conflict-banner lfs-banner" role="alert">
      {tx("lfsBanner.message", { title: <strong>{t("lfsBanner.title")}</strong> })}
    </section>
  );
}
