//! Desktop notifications after a background fetch (spec §8.1, v1.1): "the server has new
//! commits on your branch". Sent from Rust; the WebView has no notification permissions.
//!
//! Only when the number of commits the branch is behind went *up* (so the same commits are
//! announced once), only while Tenajlo isn't the focused window (the toolbar already shows
//! it), and only if Settings → Repositories allows it.

use tauri::{AppHandle, Manager, Runtime};
use tauri_plugin_notification::NotificationExt;

/// What to show.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Notice {
    pub title: String,
    pub body: String,
}

/// The notice for a background fetch that moved the branch from `before` to `after` commits
/// behind its upstream on `remote`, or `None` if nothing new arrived. `repo_name` is `None`
/// when the repository isn't in the list anymore.
pub fn new_commits(
    repo_name: Option<&str>,
    branch: Option<&str>,
    remote: &str,
    before: u32,
    after: u32,
) -> Option<Notice> {
    let branch = branch?;
    if after <= before {
        return None;
    }
    let new = after - before;
    Some(Notice {
        title: match repo_name {
            Some(repo) => crate::i18n::t_args("notifications.newChangesTitle", &[("repo", repo)]),
            None => crate::i18n::t("notifications.newChangesTitleUnnamed"),
        },
        body: crate::i18n::t_count(
            "notifications.newCommitsBody",
            u64::from(new),
            &[("remote", remote), ("branch", branch)],
        ),
    })
}

/// Shows `notice` unless Tenajlo's window has focus. Failures (no notification service, or
/// permission denied) are logged and otherwise ignored.
pub fn show<R: Runtime>(app: &AppHandle<R>, notice: &Notice) {
    let focused = app
        .webview_windows()
        .values()
        .any(|w| w.is_focused().unwrap_or(false));
    if focused {
        return;
    }
    let shown = app
        .notification()
        .builder()
        .title(&notice.title)
        .body(&notice.body)
        .show();
    if let Err(e) = shown {
        tracing::warn!(error = %e, "could not show a notification");
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn announces_only_new_commits() {
        let n = new_commits(Some("team-handbook"), Some("main"), "origin", 0, 3).unwrap();
        assert_eq!(n.title, "New changes in team-handbook");
        assert_eq!(
            n.body,
            "origin has 3 new commits on main. Pull to get them."
        );
        // Already behind by 2, now 3: one new.
        assert_eq!(
            new_commits(Some("r"), Some("main"), "origin", 2, 3)
                .unwrap()
                .body,
            "origin has 1 new commit on main. Pull to get them."
        );
        assert_eq!(new_commits(Some("r"), Some("main"), "origin", 3, 3), None);
        assert_eq!(new_commits(Some("r"), Some("main"), "origin", 3, 0), None);
        assert_eq!(
            new_commits(Some("r"), None, "origin", 0, 2),
            None,
            "detached HEAD"
        );
    }
}
