import { useEffect, useState } from "react";
import type { SyncRequest, SyncState } from "../bindings";
import { t, tn, useT, type MessageKey } from "../i18n";
import { formatProgress } from "../lib/progress";
import { formatRelative } from "../lib/time";
import { useSyncStore } from "../stores/syncStore";
import { useUiStore } from "../stores/uiStore";

type Label = {
  request: SyncRequest;
  title: string;
  detail: string;
  /** A full sentence saying what the click does, ending with the git command it runs. */
  tooltip: string;
  badge?: string;
};

/**
 * Spec §8.1 (v1.4): the button says what it will do, not the git verb: Check for changes /
 * Get 3 commits / Send 2 commits / Publish branch. The tooltip names the git command. A
 * repository with no remote gets "Publish repository" instead, which opens a dialog.
 */
export function syncLabel(state: SyncState): Label | null {
  const { action, ahead, behind, lastFetched } = state;
  const checked =
    lastFetched === null
      ? t("syncButton.neverChecked")
      : t("syncButton.checked", {
          when: formatRelative(new Date(lastFetched * 1000).toISOString()),
        });
  switch (action.type) {
    case "NoRemote":
      return null;
    case "Publish":
      return {
        request: "Publish",
        title: t("syncButton.publishBranch"),
        detail: t("syncButton.publishBranchDetail", { remote: action.remote }),
        tooltip: t("syncButton.publishBranchTooltip", { remote: action.remote }),
      };
    case "Pull":
      return {
        request: "Pull",
        title: tn("syncButton.getCommits", behind),
        detail: checked,
        badge: ahead > 0 ? `↓${behind} ↑${ahead}` : `↓${behind}`,
        tooltip:
          ahead > 0
            ? t("syncButton.divergedTooltip", {
                remote: action.remote,
                behind: tn("syncButton.commits", behind),
                ahead: tn("syncButton.commits", ahead),
              })
            : tn("syncButton.pullTooltip", behind, { remote: action.remote }),
      };
    case "Push":
      return {
        request: "Push",
        title: tn("syncButton.sendCommits", ahead),
        detail: checked,
        badge: `↑${ahead}`,
        tooltip: tn("syncButton.pushTooltip", ahead, { remote: action.remote }),
      };
    case "Fetch":
      return {
        request: "Fetch",
        title: t("syncButton.checkForChanges"),
        detail: checked,
        tooltip: t("syncButton.fetchTooltip", { remote: action.remote }),
      };
  }
}

const RUNNING_TITLE: Record<SyncRequest, MessageKey> = {
  Fetch: "syncButton.checking",
  Pull: "syncButton.gettingCommits",
  PullMerge: "syncButton.merging",
  Push: "syncButton.sending",
  Publish: "syncButton.publishing",
};

/** Re-renders once a minute, so "Checked 3 minutes ago" keeps up between fetches (with
 *  background checks off, nothing else would update it). */
function useMinuteTick() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setTick((t) => t + 1), 60_000);
    return () => window.clearInterval(timer);
  }, []);
}

export function SyncButton() {
  useMinuteTick();
  const { t } = useT();
  const state = useSyncStore((s) => s.state);
  const running = useSyncStore((s) => s.running);
  const run = useSyncStore((s) => s.run);
  const cancel = useSyncStore((s) => s.cancel);

  if (running) {
    const p = running.progress;
    return (
      <div className="sync-button running" role="status" aria-live="polite">
        <span className="toolbar-label">
          <small>{formatProgress(p)}</small>
          <span className="toolbar-value">{t(RUNNING_TITLE[running.request])}</span>
        </span>
        <progress max={100} value={p?.percent ?? undefined} aria-label={t("syncButton.progress")} />
        <button type="button" className="secondary" onClick={cancel}>
          {t("common.cancel")}
        </button>
      </div>
    );
  }

  if (state?.action.type === "NoRemote") {
    return (
      <button
        type="button"
        className="toolbar-button sync-button"
        title={t("syncButton.publishRepositoryTooltip")}
        onClick={() => useUiStore.getState().openDialog("publishRepository")}
      >
        <span className="toolbar-label">
          <small>{t("syncButton.notOnServer")}</small>
          <span className="toolbar-value">{t("syncButton.publishRepository")}</span>
        </span>
      </button>
    );
  }

  const label = state && syncLabel(state);
  if (!label) return null;
  return (
    <button
      type="button"
      className="toolbar-button sync-button"
      title={label.tooltip}
      onClick={() => void run(label.request)}
    >
      <span className="toolbar-label">
        <small>{label.detail}</small>
        <span className="toolbar-value">{label.title}</span>
      </span>
      {label.badge && <span className="sync-badge">{label.badge}</span>}
    </button>
  );
}
