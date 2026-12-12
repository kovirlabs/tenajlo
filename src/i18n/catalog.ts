import en from "../../locales/en.json";

/** One language's text: dotted keys to sentences with `{name}` placeholders (spec §8.4). */
export type Catalog = Record<string, string>;

type RawKey = keyof typeof en & string;
/** A key of plain text. */
export type MessageKey = Exclude<RawKey, `${string}#${string}`>;
/** The base of a plural key (`sync.get` for `sync.get#one` / `sync.get#other`). */
export type CountKey = RawKey extends infer K ? (K extends `${infer B}#other` ? B : never) : never;
export type Args = Record<string, string | number>;

export const ENGLISH = "en";

const files = import.meta.glob<Catalog>("../../locales/*.json", { eager: true, import: "default" });

/** Every bundled language's text, by code (`en`, `zh-Hans`). */
export const catalogs: Record<string, Catalog> = Object.fromEntries(
  Object.entries(files).map(([path, text]) => [path.replace(/^.*\/|\.json$/g, ""), text]),
);

function lookup(lang: string, key: string): string | undefined {
  return catalogs[lang]?.[key];
}

/** Fills `{name}` placeholders; unknown ones stay as written. */
export function fill(text: string, args: Args = {}): string {
  return text.replace(/\{(\w+)\}/g, (whole, name: string) =>
    name in args ? String(args[name]) : whole,
  );
}

/** The text for `key` in `lang`, else English, else the key. */
export function translate(lang: string, key: MessageKey, args?: Args): string {
  return fill(lookup(lang, key) ?? lookup(ENGLISH, key) ?? key, args);
}

const pluralRules = new Map<string, Intl.PluralRules>();

function pluralForm(lang: string, key: string, count: number): string | undefined {
  let rules = pluralRules.get(lang);
  if (!rules) {
    rules = new Intl.PluralRules(lang);
    pluralRules.set(lang, rules);
  }
  return lookup(lang, `${key}#${rules.select(count)}`) ?? lookup(lang, `${key}#other`);
}

/** The plural form of `key` for `count`, with `{count}` and `args` filled in. */
export function translateCount(lang: string, key: CountKey, count: number, args?: Args): string {
  // A language without this text falls back to English with English's plural rule.
  const text = pluralForm(lang, key, count) ?? pluralForm(ENGLISH, key, count) ?? key;
  return fill(text, { count, ...args });
}
