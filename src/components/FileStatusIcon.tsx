import type { FileStatusKind } from "../bindings";
import { useT, type MessageKey } from "../i18n";

const LABELS: Record<FileStatusKind, { short: string; label: MessageKey }> = {
  Untracked: { short: "+", label: "fileStatusIcon.newFile" },
  Added: { short: "+", label: "fileStatusIcon.newFile" },
  Modified: { short: "M", label: "fileStatusIcon.modified" },
  Deleted: { short: "−", label: "fileStatusIcon.deleted" },
  Renamed: { short: "R", label: "fileStatusIcon.renamed" },
  Copied: { short: "C", label: "fileStatusIcon.copied" },
  Conflicted: { short: "!", label: "fileStatusIcon.hasConflicts" },
};

export function FileStatusIcon({ kind }: { kind: FileStatusKind }) {
  const { t } = useT();
  const { short } = LABELS[kind];
  const label = t(LABELS[kind].label);
  return (
    <span className={`status-icon status-${kind.toLowerCase()}`} title={label} aria-label={label}>
      {short}
    </span>
  );
}
