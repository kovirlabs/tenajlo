use super::*;

fn tags(list: &[&str]) -> Vec<String> {
    list.iter().map(|s| (*s).to_owned()).collect()
}

#[test]
fn setting_wins_when_bundled() {
    assert_eq!(resolve(Some("en"), tags(&["fr-FR"])), "en");
}

#[test]
fn unknown_setting_follows_the_os() {
    // e.g. a settings.json from a newer Tenajlo with more languages.
    assert_eq!(resolve(Some("xx"), tags(&["en-GB"])), "en");
}

#[test]
fn falls_back_to_english() {
    assert_eq!(resolve(None, tags(&["xx-YY", "yy"])), "en");
    assert_eq!(resolve(None, Vec::new()), "en");
}

#[test]
fn matches_os_tags() {
    assert_eq!(match_locale("en-US"), Some("en"));
    assert_eq!(match_locale("en_GB.UTF-8"), Some("en"));
    assert_eq!(match_locale("EN"), Some("en"));
    assert_eq!(match_locale("pt-BR"), None);
    assert_eq!(match_locale(""), None);
}

#[test]
fn chinese_means_simplified_unless_traditional() {
    for tag in ["zh-Hant-TW", "zh_TW", "zh-HK", "zh-MO"] {
        assert_eq!(match_locale(tag), None, "{tag}");
    }
    for tag in ["zh-CN", "zh-Hans-CN", "zh_SG", "zh"] {
        assert_eq!(match_locale(tag), Some("zh-Hans"), "{tag}");
    }
}

#[test]
fn matches_the_bundled_languages() {
    assert_eq!(match_locale("de-AT"), Some("de"));
    assert_eq!(match_locale("es_MX.UTF-8"), Some("es"));
    assert_eq!(match_locale("fr-CA"), Some("fr"));
    assert_eq!(resolve(None, tags(&["pt-BR", "fr-BE", "en-US"])), "fr");
    assert_eq!(resolve(Some("de"), tags(&["fr-FR"])), "de");
}

#[test]
fn every_language_names_itself() {
    let names: Vec<String> = info().available.into_iter().map(|l| l.name).collect();
    assert_eq!(
        names,
        ["English", "Deutsch", "Español", "Français", "简体中文"]
    );
}

#[test]
fn fills_placeholders() {
    assert_eq!(
        fill("Hi {name}, {name}!".into(), &[("name", "Ana")]),
        "Hi Ana, Ana!"
    );
    assert_eq!(
        fill("Keep {other}".into(), &[("name", "x")]),
        "Keep {other}"
    );
}

#[test]
fn missing_text_falls_back_to_the_key() {
    assert_eq!(message("en", "no.such.key"), "no.such.key");
    assert_eq!(message("xx", "language.name"), "English");
}

#[test]
fn plural_rules() {
    assert_eq!(plural_category("en", 1), "one");
    assert_eq!(plural_category("en", 0), "other");
    assert_eq!(plural_category("fr", 0), "one");
    assert_eq!(plural_category("fr", 2), "other");
    assert_eq!(plural_category("zh-Hans", 1), "other");
}

#[test]
fn count_text_without_the_key_shows_the_key() {
    assert_eq!(count_text("en", "no.such", 2, &[]), "no.such");
}

#[test]
fn info_lists_english_by_name() {
    let info = info();
    assert_eq!(
        info.available[0],
        LanguageOption {
            code: "en".into(),
            name: "English".into()
        }
    );
}

fn repo_root() -> std::path::PathBuf {
    std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("..")
}

#[test]
fn languages_match_locale_files() {
    let mut files: Vec<String> = std::fs::read_dir(repo_root().join("locales"))
        .unwrap()
        .map(|e| e.unwrap().file_name().to_string_lossy().into_owned())
        .filter_map(|n| n.strip_suffix(".json").map(str::to_owned))
        .collect();
    files.sort();
    let mut bundled: Vec<String> = BUNDLED.iter().map(|(c, _)| (*c).to_owned()).collect();
    bundled.sort();
    assert_eq!(files, bundled, "add each locales/*.json file to BUNDLED");
}

#[test]
fn locale_files_parse() {
    for (code, json) in BUNDLED {
        serde_json::from_str::<Messages>(json).unwrap_or_else(|e| panic!("{code}.json: {e}"));
    }
}

/// Every key Rust asks for (`i18n::t("…")`, `t_args`, `t_count`, and `message_key` arms)
/// exists in en.json.
#[test]
fn every_key_used_in_rust_is_in_english() {
    let en = &catalogs()[ENGLISH];
    let mut missing = Vec::new();
    let mut checked = 0;
    let mut stack = vec![repo_root().join("src-tauri/src")];
    while let Some(dir) = stack.pop() {
        for entry in std::fs::read_dir(dir).unwrap() {
            let path = entry.unwrap().path();
            if path.is_dir() {
                stack.push(path);
                continue;
            }
            if path.extension().is_none_or(|e| e != "rs") || path.ends_with("i18n/tests.rs") {
                continue;
            }
            let text = std::fs::read_to_string(&path).unwrap();
            for key in used_keys(&text) {
                checked += 1;
                let known = en.contains_key(&key) || en.contains_key(&format!("{key}#other"));
                if !known {
                    missing.push(format!("{}: {key}", path.display()));
                }
            }
        }
    }
    assert!(
        checked > 30,
        "found only {checked} keys; is the scan broken?"
    );
    assert!(
        missing.is_empty(),
        "keys missing from locales/en.json:\n{}",
        missing.join("\n")
    );
}

/// String literals passed to `i18n::t*(` or returned by a `=> "a.b"` arm in messages.rs.
fn used_keys(text: &str) -> Vec<String> {
    let mut keys = Vec::new();
    for marker in ["i18n::t(\"", "i18n::t_args(\"", "i18n::t_count(\""] {
        for (i, _) in text.match_indices(marker) {
            let rest = &text[i + marker.len()..];
            if let Some(end) = rest.find('"') {
                keys.push(rest[..end].to_owned());
            }
        }
    }
    for (i, _) in text.match_indices("=> \"git.error.") {
        let rest = &text[i + 4..];
        if let Some(end) = rest.find('"') {
            keys.push(rest[..end].to_owned());
        }
    }
    keys
}
