import { useState } from "react";
import type { ConflictedFile, OperationKind } from "../../bindings";
import { openRepoFile } from "../../api/merge";
import { useConflictStore } from "../../stores/conflictStore";
import { useUiStore } from "../../stores/uiStore";
import { ConfirmDialog } from "../ConfirmDialog";
import { t, tn, useT, type MessageKey } from "../../i18n";

type OperationText = {
  startedOutside: MessageKey;
  abort: MessageKey;
  abortTitle: MessageKey;
  abortBody: MessageKey;
};

/** One full sentence per operation: articles and genders differ by noun in other languages. */
const TEXT: Record<OperationKind, OperationText> = {
  Merge: {
    startedOutside: "conflictBanner.merge.startedOutside",
    abort: "conflictBanner.merge.abort",
    abortTitle: "conflictBanner.merge.abortTitle",
    abortBody: "conflictBanner.merge.abortBody",
  },
  Rebase: {
    startedOutside: "conflictBanner.rebase.startedOutside",
    abort: "conflictBanner.rebase.abort",
    abortTitle: "conflictBanner.rebase.abortTitle",
    abortBody: "conflictBanner.rebase.abortBody",
  },
  CherryPick: {
    startedOutside: "conflictBanner.cherryPick.startedOutside",
    abort: "conflictBanner.cherryPick.abort",
    abortTitle: "conflictBanner.cherryPick.abortTitle",
    abortBody: "conflictBanner.cherryPick.abortBody",
  },
  Revert: {
    startedOutside: "conflictBanner.revert.startedOutside",
    abort: "conflictBanner.revert.abort",
    abortTitle: "conflictBanner.revert.abortTitle",
    abortBody: "conflictBanner.revert.abortBody",
  },
};

/** Shown while a merge (or a rebase started elsewhere) is in progress (spec §8.1). */
export function ConflictBanner({ repoId }: { repoId: string }) {
  const state = useConflictStore((s) => (s.repoId === repoId ? s.state : null));
  const markResolved = useConflictStore((s) => s.markResolved);
  const abort = useConflictStore((s) => s.abort);
  const [confirmAbort, setConfirmAbort] = useState(false);
  const [confirmMarkers, setConfirmMarkers] = useState<ConflictedFile | null>(null);
  const { t, tn, tx } = useT();
  const operation = state?.operation ?? null;
  if (!state || (!operation && state.conflicts.length === 0)) return null;

  const text = operation ? TEXT[operation] : null;
  let heading = t("conflictBanner.someConflicts");
  if (state.conflicts.length > 0) {
    if (operation === "Merge")
      heading = tn("conflictBanner.resolveToMerge", state.conflicts.length);
  } else if (operation === "Merge") {
    heading = t("conflictBanner.allResolved");
  } else if (text) {
    // With no conflicts left, an operation is always in progress here (see the early return).
    heading = t(text.startedOutside);
  }

  const open = async (path: string) => {
    const res = await openRepoFile(repoId, path);
    if (res.status === "error") useUiStore.getState().showError(res.error);
  };

  return (
    <section className="conflict-banner" role="region" aria-label={t("conflictBanner.region")}>
      <p>
        <strong>{heading}</strong>
      </p>
      {state.conflicts.length > 0 && (
        <ul className="conflict-list">
          {state.conflicts.map((f) => (
            <li key={f.path}>
              <span className="conflict-path" title={f.path}>
                {f.path}
              </span>
              <span className="muted">{describe(f)}</span>
              <button type="button" className="secondary" onClick={() => void open(f.path)}>
                {t("common.open")}
              </button>
              <button
                type="button"
                onClick={() => (f.markers ? setConfirmMarkers(f) : void markResolved([f.path]))}
              >
                {t("conflictBanner.markResolved")}
              </button>
            </li>
          ))}
        </ul>
      )}
      {text && (
        <button type="button" className="secondary" onClick={() => setConfirmAbort(true)}>
          {t(text.abort)}
        </button>
      )}
      {text && (
        <ConfirmDialog
          open={confirmAbort}
          title={t(text.abortTitle)}
          confirmLabel={t(text.abort)}
          onCancel={() => setConfirmAbort(false)}
          onConfirm={() => {
            setConfirmAbort(false);
            void abort();
          }}
        >
          <p>{t(text.abortBody)}</p>
        </ConfirmDialog>
      )}
      <ConfirmDialog
        open={confirmMarkers !== null}
        title={t("conflictBanner.markersTitle")}
        confirmLabel={t("conflictBanner.markResolvedAnyway")}
        onCancel={() => setConfirmMarkers(null)}
        onConfirm={() => {
          const file = confirmMarkers;
          setConfirmMarkers(null);
          if (file) void markResolved([file.path]);
        }}
      >
        <p>
          {tx("conflictBanner.markersBody", {
            path: <code>{confirmMarkers?.path}</code>,
            marker: <code>&lt;&lt;&lt;&lt;&lt;&lt;&lt;</code>,
          })}
        </p>
      </ConfirmDialog>
    </section>
  );
}

function describe(f: ConflictedFile): string {
  if (f.markers === null) return t("conflictBanner.conflicted");
  if (f.markers === 0) return t("conflictBanner.noMarkersLeft");
  return tn("conflictBanner.conflicts", f.markers);
}
