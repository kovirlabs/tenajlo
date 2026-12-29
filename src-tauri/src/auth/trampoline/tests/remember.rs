//! "Remember" when the operation has an account that can't answer, and when saving fails.

use super::*;
use crate::auth::saved_secrets::SavedSecretError;
use crate::auth::secrets::MemoryStore;

const LFS: [(&str, &str); 2] = [("protocol", "https"), ("host", "lfs.example.com")];
const OTHER_USER: [(&str, &str); 3] = [
    ("protocol", "https"),
    ("host", "git.example.com"),
    ("username", "evan@example.com"),
];

fn remembering() -> Option<AuthAnswer> {
    Some(AuthAnswer {
        username: Some("evan@example.com".into()),
        secret: "pw-1".into(),
        remember: true,
    })
}

fn register(t: &Trampoline, op_id: &str) -> OpToken {
    t.register("repo", op_id, CancellationToken::new(), Some(account()))
        .unwrap()
}

/// What git sends for `store` and `erase`.
fn login<'a>(host: &'a str, username: &'a str, password: &'a str) -> [(&'a str, &'a str); 4] {
    [
        ("protocol", "https"),
        ("host", host),
        ("username", username),
        ("password", password),
    ]
}

#[tokio::test]
async fn logins_the_account_cant_answer_are_remembered() {
    for (asked, host) in [
        (&LFS[..], "lfs.example.com"),
        (&OTHER_USER[..], "git.example.com"),
    ] {
        let (t, saved, count, _, _dir) = with_saved(remembering()).await;
        let op = register(&t, "op1");
        let tok = token_of(&op);
        assert!(ask_credential(&t, &tok, CredentialOp::Get, asked)
            .await
            .is_empty());
        ask(
            &t,
            &tok,
            &format!("Password for 'https://evan%40example.com@{host}': "),
        )
        .await;
        assert_eq!(count.load(Ordering::SeqCst), 1);
        let worked = login(host, "evan@example.com", "pw-1");
        ask_credential(&t, &tok, CredentialOp::Store, &worked).await;
        assert!(!op.account_used());
        drop(op);

        let op = register(&t, "op2");
        let tok = token_of(&op);
        let got = ask_credential(&t, &tok, CredentialOp::Get, asked).await;
        assert_eq!(got[1], ("password".into(), "pw-1".into()), "{host}");
        assert!(!op.account_used(), "a remembered login isn't the account's");

        ask_credential(&t, &tok, CredentialOp::Erase, &worked).await;
        assert_eq!(saved.list(), vec![], "{host}");
    }
}

#[tokio::test]
async fn the_account_token_is_never_saved_as_a_login() {
    let (t, saved, _, _, _dir) = with_saved(remembering()).await;
    let op = register(&t, "op1");
    let tok = token_of(&op);
    // The user ticks "Remember" for the LFS server; git then stores both logins.
    ask(&t, &tok, "Username for 'https://lfs.example.com': ").await;
    let own = login("git.example.com", "evan", "pat-123");
    ask_credential(&t, &tok, CredentialOp::Store, &own).await;
    assert_eq!(saved.list(), vec![]);
}

#[tokio::test]
async fn a_failed_save_is_reported() {
    let dir = tempfile::tempdir().unwrap();
    let keychain = Arc::new(MemoryStore::default());
    keychain.fail.store(true, Ordering::SeqCst);
    let saved = Arc::new(SavedSecrets::load(dir.path(), keychain));
    let failures = Arc::new(Mutex::new(Vec::new()));
    let sink = failures.clone();
    let (prompt, _, _) = user(remembering());
    let on_failed: SaveFailedFn = Arc::new(move |e| sink.lock().unwrap().push(e));
    let t = Trampoline::start_with_saved(prompt, saved, on_failed)
        .await
        .unwrap();
    let op = t
        .register("repo", "op1", CancellationToken::new(), None)
        .unwrap();
    let tok = token_of(&op);

    ask(&t, &tok, "Username for 'https://h': ").await;
    let worked = login("h", "evan@example.com", "pw-1");
    ask_credential(&t, &tok, CredentialOp::Store, &worked).await;
    ask(&t, &tok, "Enter passphrase for key '/k': ").await;

    let failures = failures.lock().unwrap();
    assert_eq!(failures.len(), 2);
    assert!(failures
        .iter()
        .all(|e| matches!(e, SavedSecretError::Secret(_))));
}
