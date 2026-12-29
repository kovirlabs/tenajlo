# Tenajlo — Desktop Git Client for Forgejo

**Status:** Draft v0.1 · **Owner:** Evan · **Name:** Tenajlo · **Bundle identifier:** `com.kovirlabs.tenajlo`

A cross-platform desktop Git client in the spirit of GitHub Desktop, built for self-hosted Forgejo instances. Built with Tauri 2 (Rust backend) and TypeScript/React (frontend).

---

## 1. Goals

1. Let people who are not Git experts clone, commit, pull, push, and branch without the CLI.
2. Make authentication painless and secure across all three methods: Git credentials over HTTPS, SSH keys, and Forgejo personal access tokens (PATs).
3. Work reliably on internal company networks: private DNS names, internal or self-signed TLS certificates, and Windows domain-joined machines.
4. Stay small, fast, and easy to maintain by one person in limited time.

## 2. Non-goals (v1)

- Pull requests, issues, reviews, or other Forgejo web features beyond repository listing. (v1.4 adds read-only links: the branch's pull request and the commit's checks, opened in the browser.)
- Interactive rebase, cherry-pick UI, reflog browsing, bisect.
- Submodule management (detect and warn only).
- Multiple windows, tabs, or a plugin system.
- GitHub or GitLab specific integrations. Generic Git remotes still work for clone/pull/push.

## 3. Target users and platforms

| Platform | Priority | Notes |
|---|---|---|
| Windows 10/11 x64 | **P0** | Most target users' workstations. Bundles MinGit. |
| Linux x64 (Ubuntu 24.04+) | P1 | Uses system git. Developer machines. |
| macOS (arm64) | P2 | Uses system git. Best effort. |

Primary users are people on teams with a self-hosted Forgejo server who work with code, documents, design files and other assets, and would rather not use the Git command line. Tenajlo is an independent project designed to be compatible with Forgejo; it is not affiliated with or endorsed by the Forgejo project.

---

## 4. Architecture

### 4.1 Lessons from GitHub Desktop (`desktop/desktop`, MIT)

| GitHub Desktop pattern | Tenajlo equivalent |
|---|---|
| `dugite`: bundled git binary, spawned per command | Rust `git` module spawning the git CLI. MinGit bundled as a Tauri sidecar on Windows. |
| `app/src/lib/git/*`: one file per git operation, typed results | `src-tauri/src/git/*`: one module per operation, typed structs |
| **Trampoline**: small helper set as `GIT_ASKPASS` / credential helper that calls back into the app over a local socket | `tenajlo-askpass` sidecar binary plus a localhost IPC server in the app, with a per-operation token |
| `AppStore` / `GitStore` / `Dispatcher` | Rust `RepoManager` owns git state. Frontend uses a Zustand store and a thin `api/` layer for Tauri commands. |
| Parses `status --porcelain=v2 -z` and custom `log --format` | Same approach |
| Progress parsing of `--progress` stderr | Same approach, emitted as Tauri events |
| SSH host-key and passphrase prompts routed to UI | Same, via `SSH_ASKPASS` and the trampoline |

Code may be ported from GitHub Desktop where useful (MIT). Ported files must keep attribution and be listed in `THIRD_PARTY_NOTICES.md`.

### 4.2 Process model

```
┌─────────────────────────── Tenajlo (Tauri app) ───────────────────────────┐
│  WebView (React + TS)                                                   │
│    UI components ── Zustand store ── api/ (typed invoke + listen)       │
│                       ▲ events (progress, repo-changed, auth-prompt)    │
│ ──────────────────────┼──────────────────── IPC (tauri commands) ────── │
│  Rust core            │                                                 │
│    commands/ ── RepoManager ── git/ (spawn git CLI, parse output)       │
│                 │            └── forgejo/ (REST client, reqwest)        │
│                 └── auth/ (keyring, accounts, trampoline server)        │
│                            ▲ localhost TCP, per-op token                │
└────────────────────────────┼────────────────────────────────────────────┘
          git.exe ── GIT_ASKPASS / credential.helper / SSH_ASKPASS ──► tenajlo-askpass (sidecar)
```

### 4.3 Responsibilities

**Rust core (`src-tauri/`)**
- Spawns all git processes. The frontend never builds git command lines.
- Owns all secrets. Tokens and passwords never cross into the WebView.
- Talks to the Forgejo REST API.
- Watches the working tree (`notify` crate, debounced) and emits `repo-changed`.
- Persists app state (repository list, accounts metadata, settings) as JSON in the app data dir.

**Frontend (`src/`)**
- Renders state and dispatches intents through typed commands.
- Contains no business logic about Git semantics beyond display.

**`tenajlo-askpass` (sidecar, Rust, `crates/askpass/`)**
- A tiny binary. Reads the prompt from argv (askpass mode) or stdin (credential-helper mode).
- Connects to `127.0.0.1:$TENAJLO_TRAMPOLINE_PORT`, sends `$TENAJLO_TRAMPOLINE_TOKEN` and the request, prints the response, then exits.
- Never stores anything.

### 4.4 Key crates and packages

| Area | Choice |
|---|---|
| App shell | Tauri 2.x (`bundle.externalBin` for the askpass sidecar, which git launches itself, so no `tauri-plugin-shell`; `tauri-plugin-dialog`) |
| Async | `tokio` |
| Typed IPC bindings | `specta` + `tauri-specta` (generate `src/bindings.ts`) |
| Secrets | `keyring` (Windows Credential Manager, macOS Keychain, Secret Service) |
| HTTP | `reqwest` 0.13 with `rustls` + `rustls-platform-verifier`, so the OS verifier and trust store apply (internal CA) |
| FS watching | `notify` + `notify-debouncer-full` |
| Open in Tenajlo links (v1.5) | `tauri-plugin-deep-link` (scheme registration, link events) + `tauri-plugin-single-instance` with its `deep-link` feature (a second launch hands its link to the running copy); both used from Rust only (§8.3) |
| OS language (v1.5) | `sys-locale` (reads the system language on Windows, macOS and Linux; its only dependency, `libc`, is already in the tree) (§8.4) |
| Errors | `thiserror` (library) / `anyhow` only at command boundary |
| Logging | `tracing` + rolling file appender, secrets redacted |
| Frontend | React 18+, TypeScript strict, Vite, Zustand, TanStack Query optional for API data |
| Diff rendering | Custom unified diff component (parse in Rust, render virtualized list) |
| Tests | `cargo test`, `tempfile`, Vitest, Forgejo in Docker for integration |

---

## 5. Git execution layer

### 5.1 Git binary resolution

1. Windows: bundled MinGit sidecar (pinned version, updated deliberately). Fall back to system git only if the user sets it in Settings.
2. Linux/macOS: system `git` from `PATH`.
3. On startup, run `git --version` and enforce a minimum of **2.40**. Show a blocking, friendly error if not met.

### 5.2 Spawning rules

- Spawn with an argument array. Never use a shell. Never interpolate user input into a string command.
- Always insert `--` before pathspecs.
- Reject user-supplied ref names or remote names that begin with `-`, and validate with `git check-ref-format`.
- Use a base environment for every invocation:
  - `GIT_TERMINAL_PROMPT=0` (never hang waiting on a TTY)
  - `GIT_ASKPASS`, `SSH_ASKPASS` → `tenajlo-askpass` path; `SSH_ASKPASS_REQUIRE=force`
  - `TENAJLO_TRAMPOLINE_PORT`, `TENAJLO_TRAMPOLINE_TOKEN` (per operation)
  - `LC_ALL=C` for parse stability (except commit message input)
  - `GIT_OPTIONAL_LOCKS=0` for read-only background commands (status, log)
- Use base `-c` options per invocation, never written to the user's global config:
  - `core.quotepath=false`
  - `credential.helper=` (clears inherited helpers), then `credential.helper=<tenajlo-askpass> credential` *when a Tenajlo account matches the remote host*. Otherwise the user's own helper chain stays intact (see §6.2).
  - Windows: `http.sslBackend=schannel` so the Windows cert store, including domain-pushed internal CAs, is trusted.
- Every operation has a timeout and is cancellable (kill the child process tree).
- At most one mutating operation per repository at a time, using a per-repo async mutex. Reads may run concurrently.

### 5.3 Operations (v1)

| Operation | Command basis | Output |
|---|---|---|
| Status | `status --porcelain=v2 --branch -z --untracked-files=all` | `WorkingDirectoryStatus` |
| Diff (file) | `diff --no-ext-diff --patience -M -z` / `diff --cached` / `diff --no-index` for untracked | `FileDiff` (hunks, lines, binary flag) |
| Stage / unstage | `add -- <paths>` / `restore --staged -- <paths>` | — |
| Stage / unstage lines (v1.1) | Index entry rebuilt as HEAD + selected changes: `cat-file blob HEAD:<path>`, `hash-object -w --path=<path> --stdin`, `update-index --cacheinfo` (or `--force-remove`) | `LineStaging` (per-line staged flags + diff token) |
| Commit | `commit -F -` (message on stdin) | commit SHA |
| Log | `log --format=<NUL-delimited custom> -z --max-count=N --skip=M` | `Commit[]` |
| Commit detail | `show --format=... --numstat -z <sha>` + per-file diff | `CommitDetail` |
| Branches | `for-each-ref --format=... refs/heads refs/remotes` | `Branch[]` |
| Checkout / create / delete | `switch`, `switch -c`, `branch -d/-D` | — |
| Fetch | `fetch --progress --prune <remote>` | progress events |
| Pull | `pull --progress --ff-only` default; setting for merge or rebase | progress events |
| Push | `push --progress <remote> <branch>`; `--set-upstream` on publish | progress events |
| Clone | `clone --progress -- <url> <path>` | progress events |
| Ahead/behind | `rev-list --left-right --count @{u}...HEAD` | `{ahead, behind}` |
| Stash | `stash push -u -m`, `stash pop`, `stash list` | — |
| Discard | `restore --worktree -- <paths>` (tracked), move to OS trash (untracked) | — |
| Ignore | append to `.gitignore` | — |
| Merge conflict detect | status codes `u` entries | conflict list |

### 5.4 Progress

Parse `--progress` stderr lines (`Receiving objects:  45% (450/1000)`, etc.) into `{ phase, percent, detail }` and emit `git-progress` events keyed by operation ID. Throttle to about 10 Hz.

### 5.5 Error mapping

Map git stderr patterns to typed errors. GitHub Desktop's `lib/git/core.ts` error table is a good reference.

| Pattern | `GitErrorKind` | UI |
|---|---|---|
| `Authentication failed` / HTTP 401/403 | `AuthFailed` | Re-auth dialog for that host |
| `Host key verification failed` | `HostKeyUnknown` | Host key confirmation dialog |
| `Permission denied (publickey)` | `SshKeyRejected` | SSH help dialog |
| `non-fast-forward` / `rejected` | `PushRejected` | "Pull first" prompt |
| `Not possible to fast-forward` | `PullDiverged` | Offer merge or rebase |
| `would be overwritten by checkout` | `LocalChangesBlock` | Offer stash and switch |
| `SSL certificate problem` | `TlsUntrusted` | Explain internal CA, link to settings |
| `Could not resolve host` | `HostUnreachable` | Check network or VPN |
| `CONFLICT` | `MergeConflict` | Conflict view |
| anything else | `Unknown` | Show raw stderr (redacted) in expandable details |

---

## 6. Authentication

### 6.1 Account model

```ts
type Account = {
  id: string;                 // uuid
  kind: "forgejo";            // future: "generic-https"
  baseUrl: string;            // https://git.example.com
  login: string;              // from GET /api/v1/user
  displayName: string;
  avatarUrl?: string;
  tokenScopes?: string[];     // if discoverable
  sshHost?: string;           // optional override, e.g. git.example.com:2222
};
// Secret stored separately in OS keychain:
//   service = "tenajlo", user = `${baseUrl}|${login}` → PAT
```

Only metadata goes to disk and to the frontend. The PAT lives only in the keychain.

### 6.2 HTTPS remotes (Git credentials + PAT)

Resolution order when git asks for credentials for `https://host/...`:

1. **Tenajlo account for this host** → return `username=<login>`, `password=<PAT>` from the keychain. Forgejo accepts PATs as the HTTPS password. If git names a user, it must be the account's login, ignoring case. When git asks about anything else during the operation (another user, or another host such as a separate LFS server), steps 3 and 4 apply; the user's own helpers stay cleared.
2. **User's existing git credential helper** (e.g. Git Credential Manager). When no Tenajlo account matches the host, Tenajlo does not override `credential.helper`, so the user's chain runs as normal.
3. **Remembered login (v1.1)** that the user saved in step 4. Tenajlo's helper is added *after* the user's helpers (never replacing them) and answers `get` from the keychain for the same protocol and host (and username, if git names one).
4. **Prompt** via the trampoline. Show a UI dialog for username and password or token, with a "Remember this password" checkbox. Git LFS asks the same helpers, so remembered logins cover it too.

Background operations never open a window: Tenajlo's prompt is off, and helpers are told not to ask (`-c credential.interactive=false`, and `GCM_INTERACTIVE=false` for Git Credential Manager, which MinGit turns on by default). Stored logins still work.

On `AuthFailed` for an account host, check the PAT with `GET /api/v1/user`. If that returns 401, the token is dead: keep the account metadata, mark it as needing sign-in, and show a re-enter-token dialog once. If the token still works, the failure is a repository permission problem: say so and keep the PAT. Never loop.

When the credential helper protocol sends `store` (the login worked), save it only if the user ticked "Remember" in this operation's dialog; a `store` for a login from the user's own helpers is ignored, and the account's own token is never saved as a login. If saving to the keychain fails, tell the user (`remember-failed` event); the operation itself goes on. On `erase` (the server rejected it), forget the remembered login if its password is the one that failed. Remembered logins are keyed `login|<protocol>|<host>|<username>` in the keychain (host lowercased, default port dropped), apart from account tokens; `$DATA/saved-secrets.json` lists them, without secrets, for Settings → Passwords.

### 6.3 SSH remotes

- Use the system OpenSSH client (Windows ships `C:\Windows\System32\OpenSSH\ssh.exe`; prefer it over MinGit's ssh so the Windows `ssh-agent` service is used). Set `core.sshCommand` per invocation.
- **Key passphrase:** `SSH_ASKPASS` → trampoline → UI dialog, which says when a previous answer was wrong. **v1.1:** a "Remember this passphrase" checkbox saves it in the keychain (`ssh-passphrase|<key path>`) right away, since OpenSSH never reports success. Later prompts for that key are answered without a dialog, including for background fetches. If OpenSSH asks again for the same key during one operation, the passphrase was wrong: it is forgotten and the dialog shows. (On Windows the ssh-agent service is another option.)
- **Unknown host key:** detect the prompt text, show host, key type, and fingerprint, and let the user accept or reject. On accept, answer `yes` so OpenSSH writes `known_hosts` itself. Tenajlo never edits `known_hosts` directly.
- **Key management (v1.1, Settings → SSH keys):** list the public keys in `~/.ssh`, generate `~/.ssh/id_ed25519` in-process (`ssh-key` crate, so a passphrase never reaches a command line; never overwrites an existing key or edits `~/.ssh/config`), and upload a public key to Forgejo (`POST /api/v1/user/keys`). Uploading needs the `write:user` scope, which sign-in doesn't ask for. Before offering "Add", and again before uploading, Tenajlo checks the token by posting an empty key: Forgejo answers 403 "required scope" without the scope and 422 with it, and creates nothing either way. Without the scope, the panel offers to replace the token with one that has `write:user`, `read:repository` and `write:repository`.

### 6.4 Forgejo sign-in flow

1. User enters an instance URL. Normalize it (add `https://`, strip trailing `/`).
2. `GET {base}/api/v1/version` checks reachability and that it is Forgejo/Gitea compatible. On TLS error, show the internal-CA explanation. A server with `REQUIRE_SIGNIN_VIEW` answers this without a token with 403 "Only signed in user is allowed to call APIs." (or 401); treat that as reachable with an unknown version, and let step 4 confirm it.
3. User pastes a PAT. Show a deep link to `{base}/user/settings/applications` and the required scopes: `read:user`, `read:repository`, `write:repository`.
4. `GET {base}/api/v1/user` with `Authorization: token <PAT>`. On success, save the account and keychain entry.
5. **v2:** OAuth2 authorization-code + PKCE flow against Forgejo's built-in OAuth2 provider, using a loopback redirect. This replaces PAT pasting for most users.

### 6.5 Trampoline protocol

- At app start, bind a TCP listener on `127.0.0.1:0` and record the port.
- For each git operation, mint a random 32-byte token, valid only for that operation's lifetime, and map it to `{ repoId, operationId, remoteUrl }`.
- Each request is one line of JSON: `{ token, mode: "askpass" | "credential", prompt?, op?: "get"|"store"|"erase", fields? }`.
- Requests with unknown or expired tokens are rejected and logged without the token.
- If the user must answer, the core emits an `auth-prompt` event to the UI and awaits the reply, with a 5-minute timeout. Cancelling or timing out kills the git process.

---

## 7. Forgejo API integration (v1 scope)

| Purpose | Endpoint |
|---|---|
| Health/version | `GET /api/v1/version` |
| Current user | `GET /api/v1/user` |
| Repos for clone dialog | `GET /api/v1/user/repos?limit=50&page=N` — includes org repos reachable through teams (verified on Forgejo 11); listing orgs would need the extra `read:organization` scope |
| User's orgs | `GET /api/v1/user/orgs` |
| SSH keys (v1.1) | `GET/POST /api/v1/user/keys` |
| Publish repository (v1.2) | `POST /api/v1/user/repos`, `POST /api/v1/orgs/{org}/repos`, `GET /api/v1/users/{user}/orgs/{org}/permissions` (`can_create_repository`) |
| Repository for a remote (v1.4) | `GET /api/v1/repos/{owner}/{repo}` (`html_url`, `default_branch`) |
| Branch pull request (v1.4) | `GET /api/v1/repos/{owner}/{repo}/pulls?state=open` (first match on `head.ref` from the same repository) |
| Commit checks (v1.4) | `GET /api/v1/repos/{owner}/{repo}/commits/{sha}/status` (combined state of Forgejo Actions and other CI) |

LFS file locks (v1.4) don't use `/api/v1`: they go through `git lfs locks/lock/unlock` (the Git LFS locking API), so the same credentials as push are used and nothing new is stored.

**Remote → Forgejo repository (v1.4):** the `origin` URL (HTTPS, `ssh://` or `git@host:owner/repo`) is parsed in Rust into host, owner and name. It matches an account when the host is the account's host (HTTPS also needs the same port and sub-path); `GET /repos/{owner}/{repo}` then confirms it and gives `html_url`. Only the `html_url` the server returns, and paths below it, are ever opened in the browser. Without a matching account, the Forgejo links and badges are hidden.

The client handles pagination via the `Link` / `X-Total-Count` headers, caches responses briefly with a refresh button, and uses a 15 s timeout.

---

## 8. UI specification

The layout mirrors GitHub Desktop, which users may already know.

```
┌───────────────────────────────────────────────────────────────────┐
│ [Current repo ▾]  [Current branch ▾]  [Fetch/Pull/Push origin ↻]   │  toolbar
├──────────────────┬────────────────────────────────────────────────┤
│ Changes | History│                                                │
│ ☑ file1.py   M   │          Diff viewer (unified)                  │
│ ☑ README.md  M   │                                                │
│ ☐ new.txt    ?   │                                                │
│                  │                                                │
│ ┌──────────────┐ │                                                │
│ │ Summary      │ │                                                │
│ │ Description  │ │                                                │
│ │[Commit to main]│                                                │
└──────────────────┴────────────────────────────────────────────────┘
```

### 8.1 Screens and dialogs
- **Welcome / first run:** sign in to Forgejo, or skip. Set git name and email (writes `user.name` and `user.email` globally only after confirmation, prefilled from the Forgejo profile).
- **Repository list (dropdown):** recent repos, filter box, "Add local…", "Clone…", "Create new…" (`git init`).
- **Clone dialog:** tabs for *Your Forgejo repos* (list from API) and *URL*. Choose HTTPS or SSH URL (SSH from M5; M4 clones HTTPS only), then the local path. Default path is `~/Documents/Tenajlo/<repo>`, configurable.
- **Changes tab:** file list with checkboxes (stage state), status icons, and a right-click menu (discard, ignore, reveal in explorer, open in editor). Commit box at the bottom. From v1.1, the diff has a checkbox per changed line and per hunk (Shift+click for a range), which stages those lines in the real index. Each line's staged state comes from comparing the HEAD → index and index → working tree diffs. Rename, conflict, symlink, submodule, and filtered or re-encoded files (LFS, `working-tree-encoding`) stay whole-file only.
- **History tab:** virtualized commit list (author, relative time, summary). Selecting one shows the changed files and diff. From v1.3, commits no remote-tracking branch contains are marked *Not pushed* (only when the repository has a remote), and a commit's full ID can be copied (right-click, or *Copy ID* in the commit header).
- **Branch dropdown:** filter, current, recent, other local, remote-only (check out creates a tracking branch), plus "New branch…". When switching with local changes, offer *Bring changes* or *Stash and switch* (GitHub Desktop behavior).
- **Toolbar sync button:** context-aware label: *Publish branch* / *Fetch origin* / *Pull origin (↓3)* / *Push origin (↑2)*, with a progress bar during the operation. From v1.4 the labels are plain verbs (see *Plain sync wording* below).
- **Publish repository (v1.2):** when the repository has no remote, the sync button reads *Publish repository* and opens a dialog: account (one per server), owner (the user or an organization where `can_create_repository` is true), name (prefilled with the folder name), description, *Private* (default on), and HTTPS or SSH (if the server has SSH turned off, its `ssh_url` is empty and HTTPS is used). Rust creates the repository on Forgejo, adds it as `origin`, and the dialog then runs the normal *Publish branch* push for the current branch (with progress, LFS and cancel). If that push fails, the repository and `origin` stay, and the sync button offers *Publish branch* to retry. A repository with no commits can't be published ("Make your first commit, then publish"); nothing is created on the server. Forgejo errors map to plain language: 409 → "You already have a repository named X", 422 → the name rules (letters, numbers, `-`, `_`, `.`).
  - **Scopes:** creating under the user needs `write:user` and `write:repository`; in an organization, `write:organization` (which also allows listing the user's organizations). Sign-in doesn't ask for these. When the dialog opens, Tenajlo checks the token the same way as SSH key upload, by posting an empty repository: 403 "required scope" means the scope is missing, 422 means it is there, and nothing is created either way. Without the scopes, the dialog offers to replace the token with one that has `read:user`, `write:user`, `read:repository`, `write:repository` and `write:organization`. Verified against Forgejo 11.
- **LFS file locks (v1.4):** for repositories that use Git LFS (and git-lfs is installed). Binary files such as images, videos and design files can't be merged, so locking one tells others you're editing it. Locks are listed with `git lfs locks --verify --json` when the repository opens, after every fetch and after locking or unlocking (the same background rules as fetch: no prompts). Changed files show *Locked by you* or *Locked by alice*. Right-click a changed file for *Lock file* / *Unlock file*. A sidebar line ("3 files locked · Manage") opens the *File locks* dialog: every lock with owner and time, *Unlock* for yours, *Force unlock…* (confirmed) for someone else's, and *Lock a file…* (native picker, limited to the repository) to lock before editing. When a checked file is locked by someone else, the commit box warns: "a.psd is locked by alice. The server will refuse your push until they unlock it." Servers without locking get a plain message in the dialog and no badges.
- **Binary file previews (v1.4):** instead of "Binary file changed", the diff pane shows the size before and after. PNG, JPEG, GIF, WebP and BMP images up to 10 MB are shown side by side (old / new); images are passed as `data:` URLs (CSP `img-src data:`), never by file path. A Git LFS file (whose diff is the pointer) shows "Stored with Git LFS" and the real sizes from the pointer, plus the lock state.
- **Forgejo links (v1.4):** when `origin` belongs to an account's server (§7), the branch dropdown shows the branch's open pull request (*#12 Fix login timeout*) with *Open pull request*, or *Create pull request* (`{html_url}/compare/{default}...{branch}`) for a pushed branch that has none. In History, the commit header has *View on Forgejo* and shows its checks (passing / failing / running, from the combined status); the right-click menu has *View on Forgejo* too, for pushed commits only. Lookups are cached briefly per repository and refresh after fetch and push.
- **Plain sync wording (v1.4):** the sync button says what it will do, not the git verb: *Check for changes* (fetch), *Get 3 commits* (pull), *Send 2 commits* (push; when the branch is both ahead and behind, it gets first), *Publish branch*. The small line reads "Checked 3 minutes ago" and the tooltip is a full sentence ("Your branch is 3 commits behind origin. Click to get them (git pull)."), so the git term stays discoverable.
- **Auth prompts:** HTTPS credentials, SSH passphrase, and host-key confirmation dialogs, all driven by `auth-prompt` events.
- **Accounts dialog (M4 interim):** list, sign in, sign out; opened from the repository dropdown and the no-repository screen. One account per server. Folds into Settings in M6.
- **Settings:** accounts, git identity, default clone path, external editor (VS Code / Notepad++ / custom), pull strategy, background fetch interval (default 5 min, 0 = off), new-commit notifications (v1.1, default on: after a background fetch, a desktop notification when the current branch fell further behind its upstream, only while Tenajlo isn't focused; sent from Rust, no WebView permission), theme (system / light / dark), language (v1.5, §8.4), git binary override.
- **Conflict banner:** lists conflicted files with "Open in editor" and "Mark resolved" (`git add`). Commit is blocked until resolved. Abort merge is available.

### 8.2 UX rules
- Every mutating action shows progress and is undoable or confirmable. Discarding changes moves untracked files to the OS trash, never hard-deletes.
- Error dialogs show a plain-language message first and raw git output behind "Details".
- Keyboard shortcuts follow GitHub Desktop where sensible (`Ctrl+Enter` commit, `Ctrl+Shift+P` push, `Ctrl+Shift+N` new branch, `Ctrl+T` repo list). Toolbar shortcuts do nothing while a dialog is open.
- Lists (changed files, history, a commit's files) are keyboard-driven listboxes: arrows/Home/End/Page keys move the selection, Space stages, the Menu key or Shift+F10 opens the row's menu (v1.3).
- Visual identity: Tenajlo's own warm "solar" palette (light and dark), not GitHub's Primer colors or toolbar/tab shapes.
- Respect the OS dark/light setting. Meet WCAG AA contrast.

### 8.3 Open in Tenajlo links (v1.5)

`tenajlo://clone?url=<percent-encoded clone URL>` opens Tenajlo with the Clone dialog on its *URL* tab and the address filled in. The purpose is Forgejo's "Open with" menu: an admin adds Tenajlo once and every repository page offers **Open with Tenajlo** next to the clone URL.

- **Forgejo setup (verified against Forgejo 11.0):** *Site administration → Configuration → Settings → Repository*, the "Open with" editors box (config key `repository.open-with.editor-apps`), one `Name = URL` line per app. Forgejo replaces `{url}` with `encodeURIComponent(<clone URL>)`, using HTTPS or SSH as chosen in the clone box. Saving the box replaces the built-in list (VS Code, VSCodium, IntelliJ), so admins who want to keep those add them back:
  ```
  Tenajlo = tenajlo://clone?url={url}
  VS Code = vscode://vscode.git/clone?url={url}
  VSCodium = vscodium://vscode.git/clone?url={url}
  ```
- **Registration:** `plugins.deep-link.desktop.schemes = ["tenajlo"]` in `tauri.conf.json`. The bundler registers the scheme in the NSIS installer (per-user, `HKCU\Software\Classes\tenajlo`), the `.deb` desktop file (`MimeType=x-scheme-handler/tenajlo`) and the macOS `Info.plist` (`CFBundleURLTypes`). Debug builds on Windows and Linux also register themselves at startup so links can be tried with `pnpm tauri dev`; macOS only honors bundled apps, so there it needs a built `.app`.
- **Delivery:** a link that starts Tenajlo arrives on the command line (Windows, Linux) or as an open event (macOS). When Tenajlo is already running, Windows and Linux start a second process; `tauri-plugin-single-instance` hands its arguments to the running copy, which focuses its window, and the second process exits. Any second launch now focuses the existing window instead of opening another copy. Rust keeps the latest valid link (`take_clone_link`) and emits `clone-link-received`. The frontend takes the link only when the main screen is up and nothing is in the way: not during startup or the welcome screen, not while another dialog is open or a clone is running. Until then the link waits.
- **Security:** the link is untrusted input from any web page.
  - It never clones by itself. It only fills in the dialog; the user still checks the folder and clicks *Clone*.
  - Rust parses and checks it (`open_link.rs`, a pure function with unit tests): scheme `tenajlo`, action `clone` (case-insensitive, an optional trailing `/`), no user, port, path or fragment, and exactly one query parameter, `url`. Links up to 4096 characters; the decoded address up to 2048, with no control characters or whitespace and no leading `-`.
  - The address must pass the same rules as the *URL* tab (§5.2): `https://`, `ssh://` or scp-style `user@host:path`; `http://` only for loopback test servers (a real server over plain `http` would send the password unencrypted); no password, nothing git or ssh could read as an option, and no `helper::address` (git remote helpers such as `ext::`). In addition, an `http(s)` address must not include a user name, since a token can be hidden there. Local paths and `file://` are refused.
  - Anything else (unknown actions or parameters, a bad address) is ignored and logged at warn level, with the parameters decoded and passed through `redact()` and the line shortened to 300 characters. The user sees nothing.
  - The frontend receives only the checked address and holds no parsing logic. The WebView gets no deep-link or single-instance permissions.

---

### 8.4 Languages (v1.5)

The app's own text is translated into German, Spanish, French and Simplified Chinese; English is the source and the fallback. The website, user guide and installer stay in English.

- **One file per language**, `locales/<code>.json` (`en`, `de`, `es`, `fr`, `zh-Hans`): a flat object of dotted keys (`settings.theme.title`) to sentences with `{name}` placeholders. Plurals are separate keys with a `#one` / `#other` suffix (only the forms a language needs; Chinese has `#other` only). Each file has `language.name`, the language's own name for the Language menu. The React UI and Rust read the same files: Vite bundles them, and Rust embeds them with `include_str!`.
- **Who translates what:** the frontend translates its own text. Rust translates the messages it produces (error messages, notifications), so `AppError.message` arrives in the user's language; git's own output (`details`) stays as git wrote it. Neither side parses the other's text.
- **Missing text** falls back to English, then to the key. Tests check that every key used in code exists in `en.json` (TypeScript checks this at compile time), and that each translation only has keys `en.json` has, with the same placeholders.
- **Choosing the language:** the `language` setting is `null` by default, meaning "same as this computer": Rust reads the OS language (`sys-locale`) and uses the first supported match (`de-AT` → `de`, `zh-CN`/`zh-Hans-*`/`zh-SG` → `zh-Hans`), else English. Settings → Appearance has a Language menu listing "Same as this computer" and each language by its own name. A change applies at once, without a restart.
- Dates and relative times ("3 hours ago") use `Intl` in the chosen language. `<html lang>` follows the chosen language.
- **Contributions:** translations are drafted for the release and open to corrections by pull request (one file per language; `CONTRIBUTING.md` explains how).

## 9. Data and persistence

| Data | Location | Format |
|---|---|---|
| Repository list (paths, last opened, alias) | `$DATA/repositories.json` | JSON, versioned schema |
| Accounts (no secrets) | `$DATA/accounts.json` | JSON |
| Remembered passwords and passphrases (names only, v1.1) | `$DATA/saved-secrets.json` | JSON, versioned schema |
| Settings | `$DATA/settings.json` | JSON |
| Secrets (PATs, remembered passwords and passphrases) | OS keychain | — |
| Logs | `$DATA/logs/` | rolling, 7 days, redacted |

`$DATA` is Tauri's app data directory for the bundle identifier `com.kovirlabs.tenajlo`: `%APPDATA%\com.kovirlabs.tenajlo` on Windows, `~/.local/share/com.kovirlabs.tenajlo` on Linux, `~/Library/Application Support/com.kovirlabs.tenajlo` on macOS.

Every JSON file has a `"schemaVersion"` field and a migration function. Writes are atomic: write to a temp file, then rename.

---

## 10. Security requirements

1. Secrets never reach the WebView, logs, crash reports, or disk outside the keychain.
2. Redact `https://user:token@host` patterns and `Authorization` headers in all logs and error details.
3. Tauri capabilities are least-privilege. The frontend gets only Tenajlo's own commands plus dialog open/save. No `fs`, `shell`, or `http` plugin access from JS.
4. Use a strict CSP with no remote scripts. All assets are bundled.
5. Never pass a shell. Use argument arrays only, with `--` before paths, and validate refs (§5.2).
6. The trampoline listener binds to loopback only, uses per-operation random tokens, and rejects everything else.
7. Never auto-accept SSH host keys. Never set `http.sslVerify=false`, and offer no UI toggle for it. Untrusted certs are fixed in the OS trust store.
8. Updates (v1.1) use the Tauri updater with signature verification, from the public GitHub Releases endpoint (`https://github.com/kovirlabs/tenajlo/releases/latest/download/latest.json`; drafts are never served). The updater runs in Rust only; the WebView gets no updater permissions. Tenajlo checks once at startup if Settings → About → "Check for updates when Tenajlo starts" is on (the default), shows a banner, and installs only when the user clicks "Install and restart", never during a fetch, pull, push or clone. The public key is in `tauri.conf.json` (`plugins.updater.pubkey`); a build without it never checks. Copies installed from a release package update in place: Windows (NSIS, passive install), macOS (`.app`), and Linux `.deb` (`dpkg -i` through `pkexec`, so the user is asked for an administrator password; the plugin falls back to a zenity/kdialog password prompt, then `sudo`). The package type is recorded in the binary by the bundler; development builds have none and never update themselves (they show a link to the release page).
9. Open in Tenajlo links (v1.5) are untrusted: checked in Rust, never clone without the user clicking *Clone*, rejected links logged only in redacted form (§8.3).
10. Repository paths opened by the user are canonicalized. Tenajlo operates only inside the selected repo root.

---

## 11. Testing strategy

| Layer | Approach |
|---|---|
| Git parsers | Rust unit tests with fixture outputs (porcelain v2, log, diff, progress lines), including unicode paths, renames, binaries, and CRLF |
| Git operations | Rust tests creating temp repos via `tempfile` plus real git, plus a bare repo as a fake remote |
| Auth/trampoline | Tests with a mocked prompt responder: token validation, timeout, cancel, erase |
| Forgejo client | Integration tests against `codeberg.org/forgejo/forgejo` in Docker (seeded user + PAT), behind `--features integration`. The same suite also runs against Gitea (`dev/gitea.yml`, current release and the last 1.x line) by pointing `TENAJLO_FORGEJO_URL` and `TENAJLO_FORGEJO_SSH_PORT` at it |
| Frontend | Vitest + React Testing Library for components and store logic. `api/` is mocked. |
| End-to-end (v1.1) | Tauri WebDriver smoke test: sign in, clone, commit, push |
| Manual matrix | Windows domain machine with internal CA, Ubuntu, SSH with passphrase key, PAT with HTTPS |

CI (GitHub Actions, `.github/workflows/ci.yml`) runs `cargo fmt --check`, `cargo clippy -D warnings` and `cargo test --workspace` on Windows, Linux and macOS, `pnpm lint`, `pnpm typecheck` and `pnpm test`, and the integration suite in Docker against Forgejo and Gitea, on every push. Version tags build the Windows installer, a Linux `.deb` and a macOS (Apple Silicon) `.dmg` into a draft GitHub Release (`release.yml`).

---

## 12. Milestones

| # | Milestone | Done when |
|---|---|---|
| M0 | Skeleton | Tauri 2 + React app builds on Windows and Linux. Specta bindings generated. Git binary detection and version check. |
| M1 | Read-only repo | Add local repo, status, file diff, history list, commit detail, branch list. FS watcher refreshes. |
| M2 | Local writes | Stage/unstage, commit, discard, ignore, create/switch/delete branch, stash-on-switch |
| M3 | Remotes over HTTPS | Fetch, pull (ff-only), push, publish, ahead/behind, progress UI. Trampoline with credential prompts and user's helper passthrough. |
| M4 | Forgejo accounts | Sign-in with PAT, keychain storage, clone dialog listing repos, automatic HTTPS auth for account hosts |
| M5 | SSH | System OpenSSH, passphrase prompt, host-key confirmation, clone via SSH URL |
| M6 | Polish and ship v1.0 | Merge on pull divergence + conflict banner, settings screen, Git LFS (bundled git-lfs, progress, auth), error mapping, Windows NSIS installer (unsigned at first; signing added once a certificate is chosen), user docs |
| v1.1 | Nice-to-haves | Hunk/line staging, SSH key generate + upload, auto-update, background fetch notifications, remembered SSH passphrases, saving prompt credentials |
| v1.2 | Publish repository | Create the repository on Forgejo (user or organization) from a local repo with no remote, add `origin`, publish the branch (§8.1) |
| v1.3 | Polish | Keyboard-driven lists, *Discard all changes…*, per-repository commit drafts (in memory), *Remove from list…* in the repository dropdown, "waiting for the fetch/push" hint, fetch on repository open and window focus when the last fetch is over a minute old (same on/off setting), *Not pushed* marker and *Copy ID* in History, solar theme |
| v1.4 | Large files and Forgejo links | LFS file locks, binary/image previews with LFS sizes, branch pull request link and badge, commit checks and *View on Forgejo*, plain sync wording (§8.1) |
| v1.5 | Open in Tenajlo | `tenajlo://clone?url=…` links fill in the Clone dialog (never clone by themselves), for Forgejo's "Open with" menu; single instance (§8.3) |
| v1.5 | Languages | The app UI in German, Spanish, French and Simplified Chinese, following the OS language, with a Language setting (§8.4) |
| v2 | Forgejo native | OAuth2 PKCE sign-in. Deferred 2026-11-05: Forgejo has no dynamic client registration, so each server's admin must register a Tenajlo OAuth2 app with a loopback redirect and Tenajlo needs its client ID; access tokens expire (about 1 h), so a refresh token must be kept in the keychain, a new stored-secret format. PAT sign-in stays. |

### 12.1 Backlog

Found in the hand tests of 2026-10-15 and 2026-11-06 and not yet done. Each is small.

1. **New repository remembers its folder.** Location always starts at the default clone folder, so making several repositories elsewhere means retyping the path. Needs a persistence decision (§13 question 6).
2. **Sync button during a merge** offers *Get commits*, which can only fail. Show the merge state (e.g. disabled, "Finish the merge first") until it is committed or aborted.
3. **Empty Changes pane** only says "No changes to show." Suggest the next step, as GitHub Desktop does: send or publish if there are commits to send, otherwise *Show in folder* / *Open in editor*.
4. **Publish repository over SSH** is offered even when the server has SSH turned off, and a failed first push leaves an `origin` that can't be changed in Tenajlo. Hide SSH when the server reports it off; let a half-done publish (server repository created, then a failure) be retried by connecting to the empty repository instead of failing with "name taken".
5. **Publish options** fail entirely when one organization lookup fails; fall back to the user's own account.
6. **Forgejo page links** trust the host in the server's `html_url`; require the account's scheme and host, or build the URL from the account address.
7. **Image previews** reload on every status refresh; key them on the file's own status entry.
8. **LFS locks:** compare paths case-insensitively where the file system is (Windows, `core.ignorecase`); take the repository lock for listings too (git-lfs can write `.git/config`); say "no server" rather than "doesn't support locks" when the repository has no remote.
9. **Forgejo link loads** can finish out of order (`forgejoStore`); a cancel sent before an operation registers is lost.

---

## 13. Open questions

1. ~~**LFS:**~~ **Answered:** yes, target users' repositories hold large binaries (images, videos, design files). Full LFS support is part of M6.
2. ~~**SSH port:**~~ **Answered:** self-hosted Forgejo often serves SSH on an alternate port such as **2222** (the dev server does). The clone dialog uses the `ssh_url` Forgejo reports (`ssh://git@host:2222/…`), so no `sshHost` override is needed unless that URL is misconfigured.
3. **Internal CA:** When a server's certificate comes from a company CA deployed through Group Policy, schannel trusts it on Windows. On Linux and macOS the CA has to be installed in the OS trust store manually.
4. ~~**Distribution:**~~ **Answered:** public release under Kovir Labs, Apache-2.0: NSIS installer built by GitHub Actions (not code-signed: decided 2026-10-10; revisited 2026-11-23 after Defender for Endpoint quarantined a release: Azure Artifact Signing likely in 2027, until then each Windows release attaches its SHA-256s for Defender false-positive submissions and allow-lists), public docs, no organization-specific defaults in the UI. From v1.0.1, releases also include a Linux `.deb` (needs system git 2.40+) and an ad-hoc-signed, un-notarized macOS `.dmg` for Apple Silicon (notarization not planned: decided 2026-10-10). Update packages for all three are signed with Tenajlo's update key (§10 item 8).
5. ~~**Pull default:**~~ **Answered:** ff-only by default. On divergence, offer "Merge the server's changes" (a merge commit); conflicts go to the conflict banner. Rebase is a Settings option without guided conflict UI.
6. **Where does New repository remember its folder?** (a) only until Tenajlo closes, no file change; (b) a new `lastNewRepositoryParent` in `settings.json` (schema version bump and migration); (c) reuse "New clones go in", changing it when the user picks another folder (simplest, but surprising if they only wanted it once).
