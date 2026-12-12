import { useId, useState } from "react";
import { getBinaryPreview } from "../api/diff";
import { getCommitDiff } from "../api/history";
import { FilePath, diffTitle } from "../components/FilePath";
import { FileStatusIcon } from "../components/FileStatusIcon";
import { CommitChecksLine } from "../components/forgejo/CommitChecksLine";
import { listKeyHandler } from "../hooks/listKeys";
import { copyText } from "../lib/clipboard";
import { useHistoryStore } from "../stores/historyStore";
import { DiffPane } from "./DiffPane";
import { useT } from "../i18n";

export function CommitDetail({ repoId }: { repoId: string }) {
  const commit = useHistoryStore((s) => s.commits.find((c) => c.sha === s.selectedSha));
  const files = useHistoryStore((s) => s.files);
  const selectedFile = useHistoryStore((s) => s.selectedFile);
  const selectFile = useHistoryStore((s) => s.selectFile);
  const idPrefix = useId();
  const [copied, setCopied] = useState<string | null>(null);
  const { t, lang } = useT();

  if (!commit) return <p className="pane-message muted">{t("commitDetail.selectCommit")}</p>;

  const active = files?.findIndex((f) => f.path === selectedFile?.path) ?? -1;
  const onKeyDown = listKeyHandler({
    count: files?.length ?? 0,
    active,
    onMove: (i) => {
      const f = files?.[i];
      if (f) {
        selectFile(f);
        document.getElementById(`${idPrefix}-${i}`)?.scrollIntoView({ block: "nearest" });
      }
    },
  });

  const copy = async () => {
    if (await copyText(commit.sha)) {
      setCopied(commit.sha);
      window.setTimeout(() => setCopied(null), 1500);
    }
  };

  return (
    <div className="commit-detail">
      <header className="commit-header">
        <h2>{commit.summary || t("commitDetail.noMessage")}</h2>
        {commit.body && <p className="commit-body">{commit.body}</p>}
        <p className="muted">
          {t("commitDetail.committedBy", {
            author: commit.authorName,
            date: new Date(commit.authorDate).toLocaleString(lang),
          })}{" "}
          · <code title={commit.sha}>{commit.shortSha}</code>{" "}
          <button
            type="button"
            className="link"
            title={t("commitDetail.copyIdTitle")}
            onClick={() => void copy()}
          >
            {copied === commit.sha ? t("commitDetail.copied") : t("commitDetail.copyId")}
          </button>
        </p>
        <CommitChecksLine repoId={repoId} commit={commit} />
      </header>
      <div className="commit-split">
        <ul
          role="listbox"
          aria-label={t("commitDetail.filesInCommit")}
          className="file-list commit-files"
          tabIndex={files?.length ? 0 : undefined}
          aria-activedescendant={active >= 0 ? `${idPrefix}-${active}` : undefined}
          onKeyDown={onKeyDown}
        >
          {files === null && <li className="pane-message muted">{t("commitDetail.loading")}</li>}
          {files?.length === 0 && (
            <li className="pane-message muted">{t("commitDetail.noFileChanges")}</li>
          )}
          {files?.map((f, i) => (
            <li
              key={f.path}
              id={`${idPrefix}-${i}`}
              role="option"
              aria-selected={f.path === selectedFile?.path}
              className={f.path === selectedFile?.path ? "file-row selected" : "file-row"}
              title={diffTitle(f.path, f.oldPath)}
              onClick={() => selectFile(f)}
            >
              <FilePath path={f.path} />
              <FileStatusIcon kind={f.kind} />
            </li>
          ))}
        </ul>
        <div className="detail">
          <DiffPane
            source={
              selectedFile
                ? {
                    key: `commit:${repoId}:${commit.sha}:${selectedFile.path}`,
                    title: diffTitle(selectedFile.path, selectedFile.oldPath),
                    renamedFrom: selectedFile.oldPath,
                    fetch: () =>
                      getCommitDiff(repoId, commit.sha, selectedFile.path, selectedFile.oldPath),
                    preview: {
                      path: selectedFile.path,
                      fetch: () =>
                        getBinaryPreview(repoId, {
                          type: "Commit",
                          sha: commit.sha,
                          path: selectedFile.path,
                          oldPath: selectedFile.oldPath,
                        }),
                    },
                  }
                : null
            }
            empty={t("commitDetail.selectFile")}
          />
        </div>
      </div>
    </div>
  );
}
