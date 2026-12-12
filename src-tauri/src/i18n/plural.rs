//! Plural categories for the bundled languages, from the CLDR rules for whole numbers. The
//! frontend uses `Intl.PluralRules`, which gives the same answers for these languages.

/// `one` or `other` for `count` in `lang`.
pub fn plural_category(lang: &str, count: u64) -> &'static str {
    match lang {
        // No plural forms.
        "zh-Hans" => "other",
        // 0 and 1 are singular.
        "fr" => {
            if count <= 1 {
                "one"
            } else {
                "other"
            }
        }
        // English, German, Spanish: only 1 is singular. (CLDR's `many` for Spanish and French
        // applies to millions, which never come up in Tenajlo's counts.)
        _ => {
            if count == 1 {
                "one"
            } else {
                "other"
            }
        }
    }
}
