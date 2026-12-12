import { useMemo, type ReactNode } from "react";
import { create } from "zustand";
import type { LanguageInfo, LanguageOption } from "../bindings";
import { fillNodes } from "./rich";
import {
  ENGLISH,
  translate,
  translateCount,
  type Args,
  type CountKey,
  type MessageKey,
} from "./catalog";

export type { CountKey, MessageKey } from "./catalog";

type LanguageState = {
  /** The language in use (`de`, `zh-Hans`). */
  lang: string;
  /** What "Same as this computer" picks. */
  system: string;
  available: LanguageOption[];
  setInfo: (info: LanguageInfo) => void;
};

/** The app's language, chosen in Rust (spec §8.4). */
export const useLanguageStore = create<LanguageState>((set) => ({
  lang: ENGLISH,
  system: ENGLISH,
  available: [],
  setInfo: (info) => {
    document.documentElement.lang = info.current;
    set({ lang: info.current, system: info.system, available: info.available });
  },
}));

/** Text in the current language, for code outside components (stores, helpers). */
export function t(key: MessageKey, args?: Args): string {
  return translate(useLanguageStore.getState().lang, key, args);
}

/** Plural text in the current language, for code outside components. */
export function tn(key: CountKey, count: number, args?: Args): string {
  return translateCount(useLanguageStore.getState().lang, key, count, args);
}

/**
 * `t` and `tn` for components; they re-render when the language changes. `tx` fills
 * placeholders with React nodes (bold names, links) so a sentence stays one key.
 */
export function useT() {
  const lang = useLanguageStore((s) => s.lang);
  return useMemo(
    () => ({
      lang,
      t: (key: MessageKey, args?: Args) => translate(lang, key, args),
      tn: (key: CountKey, count: number, args?: Args) => translateCount(lang, key, count, args),
      tx: (key: MessageKey, args: Record<string, ReactNode>) =>
        fillNodes(translate(lang, key), args),
    }),
    [lang],
  );
}
