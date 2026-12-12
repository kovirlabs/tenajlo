//! The app's language and translated text (spec §8.4).
//!
//! Text lives in `locales/<code>.json` at the repository root, shared with the frontend: a flat
//! object of dotted keys to sentences with `{name}` placeholders. Plurals are separate keys with
//! a `#one` / `#other` suffix. Missing text falls back to English, then to the key itself.

use std::collections::HashMap;
use std::sync::{OnceLock, RwLock};

use serde::Serialize;

mod plural;

pub use plural::plural_category;

/// English: the source language and the fallback.
pub const ENGLISH: &str = "en";

/// Every bundled language: its code and file. `languages_match_locale_files` checks this
/// against `locales/`.
const BUNDLED: &[(&str, &str)] = &[
    (ENGLISH, include_str!("../../../locales/en.json")),
    ("de", include_str!("../../../locales/de.json")),
    ("es", include_str!("../../../locales/es.json")),
    ("fr", include_str!("../../../locales/fr.json")),
    ("zh-Hans", include_str!("../../../locales/zh-Hans.json")),
];

type Messages = HashMap<String, String>;

fn catalogs() -> &'static HashMap<&'static str, Messages> {
    static CATALOGS: OnceLock<HashMap<&'static str, Messages>> = OnceLock::new();
    CATALOGS.get_or_init(|| {
        BUNDLED
            .iter()
            .map(|(code, json)| {
                let messages = serde_json::from_str(json).unwrap_or_else(|e| {
                    // The files are checked by tests; never take the app down for a typo.
                    tracing::error!(language = code, error = %e, "unreadable locale file");
                    Messages::new()
                });
                (*code, messages)
            })
            .collect()
    })
}

fn current_cell() -> &'static RwLock<&'static str> {
    static CURRENT: OnceLock<RwLock<&'static str>> = OnceLock::new();
    CURRENT.get_or_init(|| RwLock::new(ENGLISH))
}

/// A language Settings can offer.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct LanguageOption {
    /// e.g. `de`, `zh-Hans`.
    pub code: String,
    /// The language's own name ("Deutsch").
    pub name: String,
}

/// What the frontend needs to show text in the right language.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct LanguageInfo {
    /// The language in use now.
    pub current: String,
    /// The language "Same as this computer" picks.
    pub system: String,
    /// Bundled languages, English first.
    pub available: Vec<LanguageOption>,
}

/// Whether `code` is a bundled language.
pub fn is_supported(code: &str) -> bool {
    BUNDLED.iter().any(|(c, _)| *c == code)
}

/// The language in use now.
pub fn current() -> &'static str {
    *current_cell().read().unwrap_or_else(|p| p.into_inner())
}

/// Applies the `language` setting (`None` = follow the OS) and returns the language now in use.
pub fn apply(setting: Option<&str>) -> &'static str {
    let lang = resolve(setting, system_locales());
    *current_cell().write().unwrap_or_else(|p| p.into_inner()) = lang;
    lang
}

/// The current language, the OS one and the bundled ones.
pub fn info() -> LanguageInfo {
    let available = BUNDLED
        .iter()
        .map(|(code, _)| LanguageOption {
            code: (*code).to_owned(),
            name: lookup(code, "language.name").unwrap_or(code).to_owned(),
        })
        .collect();
    LanguageInfo {
        current: current().to_owned(),
        system: resolve(None, system_locales()).to_owned(),
        available,
    }
}

fn system_locales() -> Vec<String> {
    sys_locale::get_locales().collect()
}

/// Picks the language: the setting if it's bundled, else the first OS locale that matches a
/// bundled language, else English.
pub fn resolve(setting: Option<&str>, system: impl IntoIterator<Item = String>) -> &'static str {
    if let Some(code) = setting.and_then(bundled_code) {
        return code;
    }
    system
        .into_iter()
        .find_map(|tag| match_locale(&tag))
        .unwrap_or(ENGLISH)
}

fn bundled_code(code: &str) -> Option<&'static str> {
    BUNDLED.iter().map(|(c, _)| *c).find(|c| *c == code)
}

/// Maps an OS locale tag (`de-AT`, `zh_CN.UTF-8`, `zh-Hant-TW`) to a bundled language.
fn match_locale(tag: &str) -> Option<&'static str> {
    // POSIX tags: drop `.UTF-8` and `@euro`, and use `-`.
    let tag = tag
        .split(['.', '@'])
        .next()
        .unwrap_or(tag)
        .replace('_', "-");
    let mut parts = tag.split('-');
    let language = parts.next()?.to_ascii_lowercase();
    let rest: Vec<String> = parts.map(str::to_ascii_lowercase).collect();
    if language == "zh" {
        // Simplified unless the script or region says Traditional.
        let traditional = rest
            .iter()
            .any(|p| p == "hant" || p == "tw" || p == "hk" || p == "mo");
        return if traditional {
            None
        } else {
            bundled_code("zh-Hans")
        };
    }
    bundled_code(&language)
}

fn lookup(lang: &str, key: &str) -> Option<&'static str> {
    catalogs().get(lang)?.get(key).map(String::as_str)
}

fn message(lang: &str, key: &str) -> String {
    lookup(lang, key)
        .or_else(|| lookup(ENGLISH, key))
        .unwrap_or(key)
        .to_owned()
}

/// Fills `{name}` placeholders; unknown ones stay as written.
fn fill(mut text: String, args: &[(&str, &str)]) -> String {
    for (name, value) in args {
        text = text.replace(&format!("{{{name}}}"), value);
    }
    text
}

/// The text for `key` in the current language.
pub fn t(key: &str) -> String {
    message(current(), key)
}

/// The text for `key` with `{name}` placeholders filled in.
pub fn t_args(key: &str, args: &[(&str, &str)]) -> String {
    fill(t(key), args)
}

/// The plural form of `key` for `count` (`key#one`, `key#other`), with `{count}` and `args`
/// filled in.
pub fn t_count(key: &str, count: u64, args: &[(&str, &str)]) -> String {
    count_text(current(), key, count, args)
}

fn count_text(lang: &str, key: &str, count: u64, args: &[(&str, &str)]) -> String {
    let form = |lang: &str| {
        lookup(lang, &format!("{key}#{}", plural_category(lang, count)))
            .or_else(|| lookup(lang, &format!("{key}#other")))
    };
    // A language without this text falls back to English with English's plural rule.
    let text = form(lang)
        .or_else(|| form(ENGLISH))
        .unwrap_or(key)
        .to_owned();
    let count = count.to_string();
    fill(fill(text, &[("count", &count)]), args)
}

#[cfg(test)]
mod tests;
