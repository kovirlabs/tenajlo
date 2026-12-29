//! Serializable error returned by every Tauri command.

use serde::Serialize;

use crate::i18n;

use crate::auth::accounts::AccountError;
use crate::auth::remote_auth::PrepareError;
use crate::auth::saved_secrets::SavedSecretError;
use crate::auth::ssh_keys::SshKeyError;
use crate::editor::EditorError;
use crate::forgejo::ForgejoError;
use crate::git::clone::CloneError;
use crate::git::commit::CommitBlocker;
use crate::git::error::{GitError, GitErrorKind};
use crate::git::init::InitError;
use crate::git::sync_plan::PlanError;
use crate::repo_manager::RepoError;
use crate::settings::SettingsError;
use crate::store::accounts::AccountEntry;
use crate::updates::UpdateError;

/// Broad category the UI uses to pick a dialog.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, specta::Type)]
pub enum AppErrorKind {
    GitNotFound,
    GitUnsupported,
    GitTimedOut,
    GitCancelled,
    Git,
    UnknownRepository,
    /// A Forgejo server request failed (sign-in, repository list).
    Server,
    UnknownAccount,
    /// The account's token no longer works; `account_id` says which. UI offers "Sign in again".
    SignInRequired,
    Storage,
    InvalidInput,
    Internal,
}

/// Error shape sent to the frontend. Never contains secrets: `details` is redacted.
#[derive(Debug, Clone, Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct AppError {
    pub kind: AppErrorKind,
    /// Set when `kind == Git`.
    pub git_kind: Option<GitErrorKind>,
    /// Plain-language message for non-Git-experts.
    pub message: String,
    /// Technical details shown behind "Details".
    pub details: Option<String>,
    /// The account this error is about (`SignInRequired`, account permission problems).
    pub account_id: Option<String>,
}

impl AppError {
    /// An error with a plain message and technical details (redacted here).
    pub fn with_details(
        kind: AppErrorKind,
        message: impl Into<String>,
        details: impl AsRef<str>,
    ) -> Self {
        Self::new(kind, message, Some(crate::redact::redact(details.as_ref())))
    }

    /// Something on this computer failed (opening a folder, starting a program); `details`
    /// says what.
    pub fn internal(message: impl Into<String>, details: impl AsRef<str>) -> Self {
        Self::with_details(AppErrorKind::Internal, message, details)
    }

    /// The repository stores files with Git LFS but git-lfs isn't installed here.
    pub fn lfs_missing() -> Self {
        Self::invalid_input(i18n::t("error.lfsMissing"))
    }

    /// Rejected command input (bad id, bad path).
    pub fn invalid_input(message: impl Into<String>) -> Self {
        Self::new(AppErrorKind::InvalidInput, message, None)
    }

    /// The account's token was rejected (or is gone); the user must paste a new one.
    pub fn sign_in_required(account: &AccountEntry, details: Option<String>) -> Self {
        Self {
            account_id: Some(account.id.to_string()),
            ..Self::new(
                AppErrorKind::SignInRequired,
                i18n::t_args(
                    "error.signInRequired",
                    &[("server", &account.base_url.to_string())],
                ),
                details,
            )
        }
    }

    /// git's auth failed although the account's token is valid: a permission problem.
    pub fn account_lacks_access(account: &AccountEntry, git_error: AppError) -> Self {
        Self {
            account_id: Some(account.id.to_string()),
            message: i18n::t_args(
                "error.accountLacksAccess",
                &[
                    ("server", &account.base_url.to_string()),
                    ("login", &account.login),
                ],
            ),
            ..git_error
        }
    }

    /// A password or passphrase couldn't be remembered; the operation itself went on.
    pub fn remember_failed(err: SavedSecretError) -> Self {
        let cause = Self::from(err);
        Self {
            message: i18n::t_args("error.rememberFailed", &[("reason", &cause.message)]),
            ..cause
        }
    }

    fn new(kind: AppErrorKind, message: impl Into<String>, details: Option<String>) -> Self {
        Self {
            kind,
            git_kind: None,
            message: message.into(),
            details,
            account_id: None,
        }
    }
}

impl From<GitError> for AppError {
    fn from(err: GitError) -> Self {
        match err {
            GitError::NotFound { searched } => AppError::new(
                AppErrorKind::GitNotFound,
                i18n::t("error.gitNotFound"),
                Some(
                    searched
                        .iter()
                        .map(|p| format!("Looked in: {}", p.display()))
                        .collect::<Vec<_>>()
                        .join("\n"),
                ),
            ),
            GitError::Unsupported { found, minimum } => AppError::new(
                AppErrorKind::GitUnsupported,
                i18n::t_args(
                    "error.gitUnsupported",
                    &[
                        ("minimum", &minimum.to_string()),
                        ("found", &found.to_string()),
                    ],
                ),
                None,
            ),
            GitError::TimedOut => AppError::new(
                AppErrorKind::GitTimedOut,
                i18n::t("error.gitTimedOut"),
                None,
            ),
            GitError::Cancelled => AppError::new(
                AppErrorKind::GitCancelled,
                i18n::t("error.gitCancelled"),
                None,
            ),
            GitError::Failed { kind, stderr, .. } => AppError {
                kind: AppErrorKind::Git,
                git_kind: Some(kind),
                message: kind.user_message(),
                details: Some(stderr),
                account_id: None,
            },
            GitError::Spawn(e) => AppError::new(
                AppErrorKind::Internal,
                i18n::t("error.gitSpawn"),
                Some(e.to_string()),
            ),
            GitError::InvalidRefName(name) => AppError::new(
                AppErrorKind::InvalidInput,
                i18n::t_args("error.invalidBranchName", &[("name", &name)]),
                None,
            ),
            GitError::Parse(s) => AppError::new(
                AppErrorKind::Internal,
                i18n::t("error.gitParse"),
                Some(crate::redact::redact(&s)),
            ),
        }
    }
}

impl From<PrepareError> for AppError {
    fn from(err: PrepareError) -> Self {
        match err {
            PrepareError::SignInRequired(account) => AppError::sign_in_required(&account, None),
            PrepareError::Trampoline(e) => {
                AppError::internal(i18n::t("error.prepareSignIn"), e.to_string())
            }
        }
    }
}

impl From<CommitBlocker> for AppError {
    fn from(blocker: CommitBlocker) -> Self {
        AppError::invalid_input(match blocker {
            CommitBlocker::Conflicts => i18n::t("error.commitConflicts"),
            CommitBlocker::LfsMissing => return AppError::lfs_missing(),
            CommitBlocker::OperationInProgress => i18n::t("error.commitOperationInProgress"),
            CommitBlocker::NothingStaged => i18n::t("error.commitNothingStaged"),
        })
    }
}

impl From<PlanError> for AppError {
    fn from(err: PlanError) -> Self {
        AppError::invalid_input(match err {
            PlanError::NoRemote => i18n::t("error.planNoRemote"),
            PlanError::NotPublished => i18n::t("error.planNotPublished"),
            PlanError::Detached => i18n::t("error.planDetached"),
        })
    }
}

impl From<RepoError> for AppError {
    fn from(err: RepoError) -> Self {
        match err {
            RepoError::UnknownRepository => AppError::new(
                AppErrorKind::UnknownRepository,
                i18n::t("error.unknownRepository"),
                None,
            ),
            RepoError::OutsideRepository => {
                AppError::invalid_input(i18n::t("error.outsideRepository"))
            }
            RepoError::Git(e) => e.into(),
            RepoError::Store(e) => AppError::new(
                AppErrorKind::Storage,
                i18n::t("error.saveRepositoryList"),
                Some(crate::redact::redact(&e.to_string())),
            ),
        }
    }
}

impl From<ForgejoError> for AppError {
    fn from(err: ForgejoError) -> Self {
        let details = err.to_string();
        let (kind, message) = match &err {
            ForgejoError::InvalidUrl(reason) => (
                AppErrorKind::InvalidInput,
                i18n::t_args("error.serverInvalidUrl", &[("reason", reason)]),
            ),
            ForgejoError::TlsUntrusted(_) => (
                AppErrorKind::Server,
                GitErrorKind::TlsUntrusted.user_message(),
            ),
            ForgejoError::NotHttps(_) => (AppErrorKind::Server, i18n::t("error.serverNotHttps")),
            ForgejoError::Unreachable(_) => {
                (AppErrorKind::Server, i18n::t("error.serverUnreachable"))
            }
            ForgejoError::TimedOut => (AppErrorKind::Server, i18n::t("error.serverTimedOut")),
            ForgejoError::NotForgejo(_) => {
                (AppErrorKind::Server, i18n::t("error.serverNotForgejo"))
            }
            ForgejoError::Unauthorized => {
                (AppErrorKind::Server, i18n::t("error.serverUnauthorized"))
            }
            ForgejoError::MissingScope(_) => (
                AppErrorKind::Server,
                i18n::t_args(
                    "error.serverMissingScope",
                    &[(
                        "scopes",
                        &crate::forgejo::client::REQUIRED_SCOPES.join(", "),
                    )],
                ),
            ),
            ForgejoError::Http { status, .. } => (
                AppErrorKind::Server,
                i18n::t_args("error.serverHttp", &[("status", &status.to_string())]),
            ),
            ForgejoError::Other(_) => (AppErrorKind::Server, i18n::t("error.serverOther")),
        };
        AppError::with_details(kind, message, details)
    }
}

impl From<CloneError> for AppError {
    fn from(err: CloneError) -> Self {
        match err {
            CloneError::Git(e) => e.into(),
            other => AppError::with_details(
                AppErrorKind::InvalidInput,
                clone_message(&other),
                other.to_string(),
            ),
        }
    }
}

fn clone_message(err: &CloneError) -> String {
    match err {
        CloneError::InvalidUrl(_) => i18n::t("error.cloneInvalidUrl"),
        CloneError::DestinationExists(path) => i18n::t_args(
            "error.cloneDestinationExists",
            &[("path", &path.display().to_string())],
        ),
        CloneError::InvalidDestination(_) => i18n::t("error.cloneInvalidDestination"),
        CloneError::Io { .. } => i18n::t("error.createRepositoryFolder"),
        CloneError::Git(_) => GitErrorKind::Unknown.user_message(),
    }
}

impl From<SettingsError> for AppError {
    fn from(err: SettingsError) -> Self {
        match err {
            SettingsError::Invalid(message) => AppError::invalid_input(message),
            SettingsError::Store(e) => AppError::with_details(
                AppErrorKind::Storage,
                i18n::t("error.saveSettings"),
                e.to_string(),
            ),
        }
    }
}

impl From<InitError> for AppError {
    fn from(err: InitError) -> Self {
        match err {
            InitError::Git(e) => e.into(),
            other => AppError::with_details(
                AppErrorKind::InvalidInput,
                init_message(&other),
                other.to_string(),
            ),
        }
    }
}

fn init_message(err: &InitError) -> String {
    match err {
        InitError::InvalidName => i18n::t("error.initInvalidName"),
        InitError::InvalidLocation(_) => i18n::t("error.initInvalidLocation"),
        InitError::NotEmpty(path) => i18n::t_args(
            "error.initNotEmpty",
            &[("path", &path.display().to_string())],
        ),
        InitError::Io { .. } => i18n::t("error.createRepositoryFolder"),
        InitError::Git(_) => GitErrorKind::Unknown.user_message(),
    }
}

impl From<EditorError> for AppError {
    fn from(err: EditorError) -> Self {
        let message = match &err {
            EditorError::NotFound(name) => i18n::t_args("error.editorNotFound", &[("name", name)]),
            EditorError::Spawn { .. } => i18n::t("error.editorSpawn"),
        };
        AppError::with_details(AppErrorKind::InvalidInput, message, err.to_string())
    }
}

impl From<SshKeyError> for AppError {
    fn from(err: SshKeyError) -> Self {
        let (kind, message) = match &err {
            SshKeyError::Exists(_) => (AppErrorKind::InvalidInput, i18n::t("error.sshKeyExists")),
            SshKeyError::NotFound(_) => {
                (AppErrorKind::InvalidInput, i18n::t("error.sshKeyNotFound"))
            }
            SshKeyError::Invalid(_) => (AppErrorKind::InvalidInput, i18n::t("error.sshKeyInvalid")),
            SshKeyError::Generate(_) | SshKeyError::Io { .. } => {
                (AppErrorKind::Internal, i18n::t("error.sshKeySave"))
            }
        };
        AppError::with_details(kind, message, err.to_string())
    }
}

impl From<SavedSecretError> for AppError {
    fn from(err: SavedSecretError) -> Self {
        let (kind, message) = match &err {
            SavedSecretError::Unknown => (
                AppErrorKind::InvalidInput,
                i18n::t("error.savedSecretUnknown"),
            ),
            SavedSecretError::ReadOnly => {
                (AppErrorKind::Storage, i18n::t("error.savedSecretReadOnly"))
            }
            SavedSecretError::Secret(_) => {
                (AppErrorKind::Storage, i18n::t("error.savedSecretKeychain"))
            }
            SavedSecretError::Store(_) => {
                (AppErrorKind::Storage, i18n::t("error.savedSecretStore"))
            }
        };
        AppError::with_details(kind, message, err.to_string())
    }
}

impl From<UpdateError> for AppError {
    fn from(err: UpdateError) -> Self {
        let (kind, message) = match &err {
            UpdateError::NotConfigured => (
                AppErrorKind::InvalidInput,
                i18n::t("error.updateNotConfigured"),
            ),
            UpdateError::TimedOut | UpdateError::Updater(_) => {
                (AppErrorKind::Server, i18n::t("error.updateFailed"))
            }
        };
        AppError::with_details(kind, message, err.to_string())
    }
}

impl From<AccountError> for AppError {
    fn from(err: AccountError) -> Self {
        match err {
            AccountError::UnknownAccount => AppError::new(
                AppErrorKind::UnknownAccount,
                i18n::t("error.unknownAccount"),
                None,
            ),
            AccountError::SignInRequired(account) => AppError::sign_in_required(&account, None),
            AccountError::ReadOnly => AppError::new(
                AppErrorKind::Storage,
                i18n::t("error.accountsReadOnly"),
                None,
            ),
            AccountError::Secret(e) => AppError::with_details(
                AppErrorKind::Storage,
                i18n::t("error.accountsKeychain"),
                e.to_string(),
            ),
            AccountError::Store(e) => AppError::with_details(
                AppErrorKind::Storage,
                i18n::t("error.saveAccounts"),
                e.to_string(),
            ),
        }
    }
}

#[cfg(test)]
mod tests;
