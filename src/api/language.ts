import { commands, type LanguageInfo } from "../bindings";

/** The language in use, the OS one and the bundled ones (spec §8.4). */
export function getLanguageInfo(): Promise<LanguageInfo> {
  return commands.getLanguageInfo();
}
