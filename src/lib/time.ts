import { t, useLanguageStore } from "../i18n";

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 365 * 24 * 3600],
  ["month", 30 * 24 * 3600],
  ["week", 7 * 24 * 3600],
  ["day", 24 * 3600],
  ["hour", 3600],
  ["minute", 60],
];

const formats = new Map<string, Intl.RelativeTimeFormat>();

function relativeFormat(lang: string): Intl.RelativeTimeFormat {
  let rtf = formats.get(lang);
  if (!rtf) {
    rtf = new Intl.RelativeTimeFormat(lang, { numeric: "auto" });
    formats.set(lang, rtf);
  }
  return rtf;
}

/** "3 hours ago", "yesterday", "just now", in the app's language. */
export function formatRelative(iso: string, now: Date = new Date()): string {
  const lang = useLanguageStore.getState().lang;
  const then = Date.parse(iso);
  if (Number.isNaN(then)) return "";
  const seconds = Math.round((then - now.getTime()) / 1000);
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size)
      return relativeFormat(lang).format(Math.round(seconds / size), unit);
  }
  return t("time.justNow");
}
