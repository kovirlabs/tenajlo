import type { Progress } from "../bindings";
import { t } from "../i18n";

/** "Receiving objects 45%" for a progress event; "Starting…" before the first one. */
export function formatProgress(progress: Progress | null): string {
  if (!progress) return t("progress.starting");
  return progress.percent === null
    ? progress.phase
    : t("progress.phasePercent", { phase: progress.phase, percent: progress.percent });
}
