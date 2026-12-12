import { useT } from "../i18n";

type Props = { details: string | null };

/** Raw technical output, hidden behind a "Details" toggle (spec §8.2). */
export function ErrorDetails({ details }: Props) {
  const { t } = useT();
  if (!details) return null;
  return (
    <details className="error-details">
      <summary>{t("common.details")}</summary>
      <pre>{details}</pre>
    </details>
  );
}
