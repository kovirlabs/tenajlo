//! The plain-language message shown for each [`GitErrorKind`]. Written for non-Git-experts; the
//! text is in `locales/*.json` (spec §8.4).

use super::GitErrorKind;
use crate::i18n;

impl GitErrorKind {
    /// Plain-language message for a classified git failure (spec §5.5), in the app's language.
    pub fn user_message(self) -> String {
        i18n::t(self.message_key())
    }

    /// The `locales/*.json` key of [`Self::user_message`].
    pub fn message_key(self) -> &'static str {
        match self {
            GitErrorKind::AuthFailed => "git.error.authFailed",
            GitErrorKind::HostKeyUnknown => "git.error.hostKeyUnknown",
            GitErrorKind::HostKeyChanged => "git.error.hostKeyChanged",
            GitErrorKind::SshKeyRejected => "git.error.sshKeyRejected",
            GitErrorKind::PushRejected => "git.error.pushRejected",
            GitErrorKind::PullDiverged => "git.error.pullDiverged",
            GitErrorKind::LocalChangesBlock => "git.error.localChangesBlock",
            GitErrorKind::TlsUntrusted => "git.error.tlsUntrusted",
            GitErrorKind::HostUnreachable => "git.error.hostUnreachable",
            GitErrorKind::MergeConflict => "git.error.mergeConflict",
            GitErrorKind::NotARepository => "git.error.notARepository",
            GitErrorKind::DubiousOwnership => "git.error.dubiousOwnership",
            GitErrorKind::IdentityMissing => "git.error.identityMissing",
            GitErrorKind::BranchExists => "git.error.branchExists",
            GitErrorKind::BranchNotMerged => "git.error.branchNotMerged",
            GitErrorKind::ProtectedBranch => "git.error.protectedBranch",
            GitErrorKind::PushDeclined => "git.error.pushDeclined",
            GitErrorKind::PushTooLarge => "git.error.pushTooLarge",
            GitErrorKind::RemoteBranchMissing => "git.error.remoteBranchMissing",
            GitErrorKind::RepositoryLocked => "git.error.repositoryLocked",
            GitErrorKind::PathTooLong => "git.error.pathTooLong",
            GitErrorKind::DiskFull => "git.error.diskFull",
            GitErrorKind::TlsRevocationCheck => "git.error.tlsRevocationCheck",
            GitErrorKind::LfsFailed => "git.error.lfsFailed",
            GitErrorKind::LfsFileLocked => "git.error.lfsFileLocked",
            GitErrorKind::LfsAlreadyLocked => "git.error.lfsAlreadyLocked",
            GitErrorKind::LfsLockNotYours => "git.error.lfsLockNotYours",
            GitErrorKind::LfsLocksUnsupported => "git.error.lfsLocksUnsupported",
            GitErrorKind::RepositoryNotFound => "git.error.repositoryNotFound",
            GitErrorKind::Unknown => "git.error.unknown",
        }
    }
}
