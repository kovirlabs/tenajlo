import { useState } from "react";
import type { Identity, SyncRequest } from "../bindings";
import { commitChanges, getIdentity, undoCommit } from "../api/changes";
import { IdentityDialog } from "../components/IdentityDialog";
import { useChangesStore } from "../stores/changesStore";
import { useMerging } from "../stores/conflictStore";
import { useDraft, useDraftStore } from "../stores/draftStore";
import { useSyncStore } from "../stores/syncStore";
import { useLockStore } from "../stores/lockStore";
import { useAsyncEffect } from "../hooks/useAsyncEffect";
import { formatRelative } from "../lib/time";
import { useT, type MessageKey } from "../i18n";

type LastCommit = {
  sha: string;
  summary: string;
  branch: string | null;
  at: string;
  /** Merge commits can't be undone (git/undo.rs refuses them). */
  merge: boolean;
};

/** Summary + description + "Commit to <branch>" (spec §8). Ctrl/Cmd+Enter commits. The
 *  message is a per-repository draft, so switching repositories doesn't lose it. */
/** What a queued change is waiting for, in plain words. */
const WAITING_LABEL: Record<SyncRequest, MessageKey> = {
  Fetch: "commitBox.waitingForFetch",
  Pull: "commitBox.waitingForPull",
  PullMerge: "commitBox.waitingForMerge",
  Push: "commitBox.waitingForPush",
  Publish: "commitBox.waitingForPublish",
};

/** A warning when an included file is locked by someone else (their lock blocks the push). */
function useLockedByOthers(): string | null {
  const files = useChangesStore((s) => s.status?.files);
  const locks = useLockStore((s) => (s.available ? s.locks : null));
  const { t, tn } = useT();
  if (!files || !locks) return null;
  const included = new Set(files.filter((f) => f.staged !== "None").map((f) => f.path));
  const theirs = locks.filter((l) => !l.ours && included.has(l.path));
  const first = theirs[0];
  if (!first) return null;
  const who = first.owner || t("commitBox.someoneElse");
  return theirs.length === 1
    ? t("commitBox.lockedByOther", { path: first.path, who })
    : tn("commitBox.lockedByOthers", theirs.length, { path: first.path, who });
}

export function CommitBox({ repoId }: { repoId: string }) {
  const status = useChangesStore((s) => s.status);
  const busy = useChangesStore((s) => s.busy);
  const mutate = useChangesStore((s) => s.mutate);
  const draft = useDraft(repoId);
  const updateDraft = useDraftStore((s) => s.update);
  const clearDraft = useDraftStore((s) => s.clear);
  const { description, summaryTouched } = draft;
  // Until the user types, a merge's summary is prefilled from git's merge message.
  const { merging, otherOperation, summary: mergeSummary } = useMerging();
  const summary = !summaryTouched && merging && mergeSummary ? mergeSummary : draft.summary;
  const waitingFor = useSyncStore((s) =>
    s.running ? s.running.request : s.backgroundFetching ? "Fetch" : null,
  );
  const [identity, setIdentity] = useState<Identity | null>(null);
  const [askIdentity, setAskIdentity] = useState(false);
  const [lastCommit, setLastCommit] = useState<LastCommit | null>(null);

  const [identityVersion, setIdentityVersion] = useState(0);
  const { t, tx } = useT();

  useAsyncEffect(
    async (live) => {
      const res = await getIdentity(repoId);
      if (live() && res.status === "ok") setIdentity(res.data);
    },
    [repoId, identityVersion],
  );

  const anyStaged = status?.files.some((f) => f.staged !== "None") ?? false;
  const lockedByOthers = useLockedByOthers();
  const conflicts = status?.hasConflicts ?? false;
  const canCommit =
    !busy && !conflicts && !otherOperation && (anyStaged || merging) && summary.trim() !== "";
  const branch = status?.branch.name ?? t("commitBox.detachedHead");
  const missingIdentity = identity !== null && (!identity.name || !identity.email);

  const commit = async () => {
    if (!canCommit) return;
    if (missingIdentity) return setAskIdentity(true);
    const committedSummary = summary.trim();
    const committedBranch = status?.branch.name ?? null;
    const res = await mutate((id) => commitChanges(id, summary, description));
    if (res?.status === "ok") {
      setLastCommit({
        sha: res.data,
        summary: committedSummary,
        branch: committedBranch,
        at: new Date().toISOString(),
        merge: merging,
      });
      clearDraft(repoId);
    }
  };

  const undo = async () => {
    if (!lastCommit) return;
    const { sha } = lastCommit;
    const res = await mutate((id) => undoCommit(id, sha));
    if (res?.status === "ok") {
      updateDraft(repoId, {
        summary: res.data.summary,
        summaryTouched: true,
        description: res.data.description,
      });
      setLastCommit(null);
    }
  };

  // Only offer Undo for an ordinary commit while it is still the tip of the branch it was made
  // on, and not on the server yet (with an upstream, nothing ahead means it was pushed).
  const tip = status?.branch;
  const canUndo =
    lastCommit !== null &&
    !lastCommit.merge &&
    tip?.tip === lastCommit.sha &&
    tip.name === lastCommit.branch &&
    !(tip.upstream && tip.ahead === 0);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      void commit();
    }
  };

  return (
    <div className="commit-box">
      {canUndo && (
        <div className="undo-bar" role="status">
          <span>
            {tx("commitBox.committed", {
              when: formatRelative(lastCommit.at),
              summary: <strong>{lastCommit.summary}</strong>,
            })}
          </span>
          <button type="button" className="secondary" disabled={busy} onClick={() => void undo()}>
            {t("commitBox.undo")}
          </button>
        </div>
      )}
      <input
        className="commit-summary-input"
        placeholder={t("commitBox.summaryPlaceholder")}
        aria-label={t("commitBox.summaryLabel")}
        value={summary}
        onChange={(e) => updateDraft(repoId, { summary: e.target.value, summaryTouched: true })}
        onKeyDown={onKeyDown}
      />
      <textarea
        placeholder={t("commitBox.descriptionPlaceholder")}
        aria-label={t("commitBox.descriptionLabel")}
        rows={3}
        value={description}
        onChange={(e) => updateDraft(repoId, { description: e.target.value })}
        onKeyDown={onKeyDown}
      />
      {conflicts && <p className="commit-hint">{t("commitBox.resolveConflicts")}</p>}
      {!conflicts && !merging && !anyStaged && (status?.files.length ?? 0) > 0 && (
        <p className="commit-hint">{t("commitBox.tickFiles")}</p>
      )}
      {lockedByOthers && (
        <p className="commit-hint" role="status">
          {lockedByOthers}
        </p>
      )}
      {busy && waitingFor && (
        <p className="commit-hint muted" role="status">
          {t(WAITING_LABEL[waitingFor])}
        </p>
      )}
      {missingIdentity && (
        <p className="commit-hint">
          {t("commitBox.needsIdentity")}{" "}
          <button type="button" className="link" onClick={() => setAskIdentity(true)}>
            {t("commitBox.setUpIdentity")}
          </button>
        </p>
      )}
      <button
        type="button"
        className="commit-button"
        title={t(merging ? "commitBox.commitMergeTo" : "commitBox.commitTo", { branch })}
        disabled={!canCommit}
        onClick={() => void commit()}
      >
        {tx(merging ? "commitBox.commitMergeTo" : "commitBox.commitTo", {
          branch: <strong>{branch}</strong>,
        })}
      </button>
      {identity && (
        <IdentityDialog
          open={askIdentity}
          initial={identity}
          onClose={() => setAskIdentity(false)}
          onSaved={() => {
            setAskIdentity(false);
            setIdentityVersion((v) => v + 1);
          }}
        />
      )}
    </div>
  );
}
