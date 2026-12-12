import { describe, expect, it } from "vitest";
import {
  catalogs,
  fill,
  translate,
  translateCount,
  type CountKey,
  type MessageKey,
} from "./catalog";

describe("fill", () => {
  it("fills placeholders and leaves unknown ones", () => {
    expect(fill("Hi {name}, {name}! {other}", { name: "Ana" })).toBe("Hi Ana, Ana! {other}");
    expect(fill("{count} files", { count: 3 })).toBe("3 files");
  });
});

describe("translate", () => {
  it("uses English for a language without the text", () => {
    expect(translate("xx", "settings.theme.title")).toBe("Theme");
  });

  it("shows the key when no language has it", () => {
    expect(translate("en", "no.such.key" as MessageKey)).toBe("no.such.key");
    expect(translateCount("en", "no.such" as CountKey, 2)).toBe("no.such");
  });

  it("fills placeholders", () => {
    expect(translate("en", "startup.gitOutdated.details", { path: "/usr/bin/git" })).toBe(
      "Git found at: /usr/bin/git",
    );
  });
});

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
const baseKey = (key: string) => key.replace(/#\w+$/, "");

describe("locale files", () => {
  const en = catalogs.en ?? {};
  const english = new Set(Object.keys(en).map(baseKey));

  it("includes English", () => {
    expect(en["language.name"]).toBe("English");
  });

  // Translations are edited by hand; catch typos in keys and placeholders before release.
  for (const [code, catalog] of Object.entries(catalogs)) {
    it(`${code}.json matches en.json`, () => {
      expect(catalog["language.name"], "language.name").toBeTruthy();
      for (const [key, text] of Object.entries(catalog)) {
        expect(english.has(baseKey(key)), `${code}: unknown key ${key}`).toBe(true);
        expect(typeof text, key).toBe("string");
        const source = en[key] ?? en[`${baseKey(key)}#other`] ?? "";
        const expected = placeholders(source).filter((p) => p !== "count");
        const actual = placeholders(text).filter((p) => p !== "count");
        expect(actual, `${code}: placeholders of ${key}`).toEqual(expected);
      }
    });
  }
});

describe("fillNodes", () => {
  it("puts nodes into placeholders", async () => {
    const { fillNodes } = await import("./rich");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { createElement } = await import("react");
    const html = renderToStaticMarkup(
      createElement(
        "p",
        null,
        fillNodes("Signing in as {user} {other}", { user: createElement("strong", null, "ana") }),
      ),
    );
    expect(html).toBe("<p>Signing in as <strong>ana</strong> {other}</p>");
  });
});
