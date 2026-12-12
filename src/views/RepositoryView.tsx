import type { Repository } from "../bindings";
import { useChangesStore } from "../stores/changesStore";
import { useUiStore, type Tab } from "../stores/uiStore";
import { getBinaryPreview, getWorkingDiff } from "../api/diff";
import { useRepoRefresh } from "../hooks/useRepoRefresh";
import { useBackgroundFetch } from "../hooks/useBackgroundFetch";
import { ConflictBanner } from "../components/conflicts/ConflictBanner";
import { LfsBanner } from "../components/LfsBanner";
import { LocksLine } from "../components/locks/LocksLine";
import { useLockRefresh } from "../hooks/useLockRefresh";
import { useForgejoLinkRefresh } from "../hooks/useForgejoLinkRefresh";
import { ChangesList } from "./ChangesList";
import { CommitBox } from "./CommitBox";
import { CommitDetail } from "./CommitDetail";
import { diffTitle } from "../components/FilePath";
import { DiffPane } from "./DiffPane";
import { HistoryList } from "./HistoryList";
import { useT, type MessageKey } from "../i18n";

const TABS: { id: Tab; label: MessageKey }[] = [
  { id: "changes", label: "repositoryView.changesTab" },
  { id: "history", label: "repositoryView.historyTab" },
];

/** Main view for an open repository: sidebar tabs + detail pane. */
export function RepositoryView({ repo }: { repo: Repository }) {
  const tab = useUiStore((s) => s.tab);
  const setTab = useUiStore((s) => s.setTab);
  const selectedPath = useChangesStore((s) => s.selectedPath);
  const status = useChangesStore((s) => s.status);
  const busy = useChangesStore((s) => s.busy);
  const setLinesStaged = useChangesStore((s) => s.setLinesStaged);
  const { t } = useT();
  const renamedFrom = status?.files.find((f) => f.path === selectedPath)?.oldPath ?? null;
  useRepoRefresh(repo.id);
  useBackgroundFetch(repo.id);
  useLockRefresh(repo.id);
  useForgejoLinkRefresh(repo.id);

  return (
    <div className="repo-view">
      <aside className="sidebar">
        <LfsBanner repoId={repo.id} />
        <ConflictBanner repoId={repo.id} />
        <LocksLine repoId={repo.id} />
        <div role="tablist" className="tabs">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              className="tab"
              onClick={() => setTab(item.id)}
            >
              {t(item.label)}
            </button>
          ))}
        </div>
        {tab === "changes" ? (
          <>
            <ChangesList />
            <CommitBox key={repo.id} repoId={repo.id} />
          </>
        ) : (
          <HistoryList />
        )}
      </aside>
      <section className="detail" aria-label={t("common.details")}>
        {tab === "changes" && (
          <DiffPane
            source={
              selectedPath === null
                ? null
                : {
                    key: `work:${repo.id}:${selectedPath}`,
                    title: diffTitle(selectedPath, renamedFrom),
                    renamedFrom,
                    fetch: () => getWorkingDiff(repo.id, selectedPath),
                    preview: {
                      path: selectedPath,
                      fetch: () =>
                        getBinaryPreview(repo.id, {
                          type: "Working",
                          path: selectedPath,
                          oldPath: renamedFrom,
                        }),
                    },
                  }
            }
            version={status}
            empty={t("repositoryView.noChangesToShow")}
            busy={busy}
            onStageLines={(token, lines, staged) => {
              if (selectedPath !== null) void setLinesStaged(selectedPath, token, lines, staged);
            }}
          />
        )}
        {tab === "history" && <CommitDetail repoId={repo.id} />}
      </section>
    </div>
  );
}
