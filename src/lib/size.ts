import { t, tn, type MessageKey } from "../i18n";

const UNITS: MessageKey[] = [
  "size.kilobytes",
  "size.megabytes",
  "size.gigabytes",
  "size.terabytes",
];

/** "812 bytes", "4.0 KB", "12.3 MB" (1 KB = 1024 bytes, like Windows Explorer). */
export function formatSize(bytes: number): string {
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length) {
    value /= 1024;
    unit += 1;
  }
  if (unit === 0) return tn("size.bytes", bytes);
  return t(UNITS[unit - 1] ?? "size.terabytes", { value: value.toFixed(value < 10 ? 1 : 0) });
}

/** "+2.0 KB", "−512 bytes", or "" when equal. */
export function formatSizeChange(before: number, after: number): string {
  if (before === after) return "";
  const sign = after > before ? "+" : "−";
  return `${sign}${formatSize(Math.abs(after - before))}`;
}
