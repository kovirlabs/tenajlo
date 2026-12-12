// Invented demo data for screenshots (scripts/screenshots.mjs). No real people, companies or
// servers: everything lives on git.example.com.
import type {
  Account,
  BranchList,
  Commit,
  CommitFile,
  FileDiff,
  LocalSshKey,
  OperationState,
  RemoteRepository,
  SavedSecretInfo,
  Repository,
  Settings,
  SyncState,
  WorkingDirectoryStatus,
} from "../src/bindings";

const HOUR = 3600_000;
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();

export const repository: Repository = {
  id: "7d0c1c5e-2f4a-4b8e-9a51-3c2b9d6f0a11",
  name: "company-website",
  path: "C:\\Users\\sam\\Documents\\Tenajlo\\company-website",
  missing: false,
};

export const otherRepositories: Repository[] = [
  {
    id: "a1f3e2d4-0000-4000-8000-000000000002",
    name: "brand-assets",
    path: "C:\\Users\\sam\\Documents\\Tenajlo\\brand-assets",
    missing: false,
  },
  {
    id: "a1f3e2d4-0000-4000-8000-000000000003",
    name: "employee-handbook",
    path: "C:\\Users\\sam\\Documents\\Tenajlo\\employee-handbook",
    missing: false,
  },
];

export const account: Account = {
  id: "5b2e9c1d-7a3f-4e6b-8c0d-1f2a3b4c5d6e",
  kind: "forgejo",
  baseUrl: "https://git.example.com",
  login: "sam",
  displayName: "Sam Rivera",
  avatarUrl: null,
  needsSignIn: false,
};

export const sshKeys: LocalSshKey[] = [
  {
    fileName: "id_ed25519.pub",
    keyType: "ssh-ed25519",
    comment: "Work laptop",
    fingerprint: "SHA256:EFkhbrl2BVgz/5dqpHPiNUBnSJ4TW94gTxr4Owcbt5Y",
  },
  {
    fileName: "id_rsa_old.pub",
    keyType: "ssh-rsa",
    comment: "sam@old-pc",
    fingerprint: "SHA256:q3Ad8mNVh2vXcP0yL7kR1sTbG9wEoZuJ4fHiK6nMxY0",
  },
];

export const savedSecrets: SavedSecretInfo[] = [
  {
    type: "Login",
    id: "login|https|builds.example.com|sam",
    host: "builds.example.com",
    username: "sam",
  },
  {
    type: "Passphrase",
    id: "ssh-passphrase|C:\\Users\\sam\\.ssh\\id_ed25519",
    key: "C:\\Users\\sam\\.ssh\\id_ed25519",
  },
];

export const settings: Settings = {
  theme: "Light",
  defaultCloneFolder: null,
  pullStrategy: "FastForwardOnly",
  backgroundFetchMinutes: 5,
  notifyNewCommits: true,
  gitPath: null,
  editor: { kind: "VsCode" },
  welcomeCompleted: true,
  checkForUpdates: false,
  language: null,
};

export const status: WorkingDirectoryStatus = {
  branch: {
    name: "feature/contact-callback",
    tip: "c41f9a2e8b7d6c5a4f3e2d1c0b9a8f7e6d5c4b3a",
    upstream: "origin/feature/contact-callback",
    ahead: 2,
    behind: 0,
    upstreamGone: false,
  },
  files: [
    {
      path: "src/contact.html",
      oldPath: null,
      kind: "Modified",
      staged: "Full",
      submodule: false,
    },
    { path: "src/callback.js", oldPath: null, kind: "Added", staged: "Full", submodule: false },
    {
      path: "design/homepage-hero.psd",
      oldPath: null,
      kind: "Modified",
      staged: "Full",
      submodule: false,
    },
    {
      path: "docs/style-guide.md",
      oldPath: null,
      kind: "Modified",
      staged: "None",
      submodule: false,
    },
    {
      path: "scripts/resize_images.py",
      oldPath: null,
      kind: "Untracked",
      staged: "None",
      submodule: false,
    },
  ],
  hasConflicts: false,
};

const line = (
  kind: "Context" | "Add" | "Delete",
  text: string,
  o: number | null,
  n: number | null,
) => ({
  kind,
  text,
  oldLine: o,
  newLine: n,
  noNewline: false,
});

export const contactPageDiff: FileDiff = {
  type: "Text",
  hunks: [
    {
      header: '@@ -12,14 +12,19 @@ <main id="content">',
      lines: [
        line("Context", '<section class="contact">', 12, 12),
        line("Context", "  <h1>Contact us</h1>", 13, 13),
        line("Context", "  <p>We usually reply within one business day.</p>", 14, 14),
        line("Add", '  <p class="hours">Phone lines are open Monday to Friday,', null, 15),
        line("Add", "  9:00 to 17:00.</p>", null, 16),
        line("Context", '  <form action="/api/contact" method="post">', 15, 17),
        line("Context", "", 16, 18),
        line("Delete", '    <label>Name <input name="name"></label>', 17, null),
        line("Add", '    <label>Your name <input name="name" required></label>', null, 19),
        line("Context", "", 18, 20),
        line("Context", '    <label>Email <input name="email" type="email"></label>', 19, 21),
        line("Context", '    <label>Message <textarea name="message"></textarea></label>', 20, 22),
        line("Context", '    <label>Topic <select name="topic"></select></label>', 21, 23),
        line("Add", "", null, 24),
        line("Add", "    <!-- Ask for a phone number only if they want a call back -->", null, 25),
        line(
          "Add",
          '    <label><input type="checkbox" name="callback"> Call me back</label>',
          null,
          26,
        ),
        line("Add", '    <label>Phone <input name="phone" type="tel"></label>', null, 27),
        line("Context", "", 22, 28),
        line("Delete", '    <p class="note">We never share your details.</p>', 23, null),
        line(
          "Add",
          '    <p class="note">We never share your details. <a href="/privacy">Privacy</a></p>',
          null,
          29,
        ),
        line("Context", '    <button type="submit">Send</button>', 24, 30),
        line("Context", "  </form>", 25, 31),
      ],
    },
  ],
};

const commit = (n: number, summary: string, author: string, hoursAgo: number): Commit => {
  // Deterministic, realistic-looking 40-hex-digit IDs.
  // 32-bit integer LCG: plain float maths loses precision and made most IDs all zeros.
  let x = Math.imul(n, 2654435761) >>> 0;
  const sha = Array.from({ length: 40 }, () => {
    x = (Math.imul(x, 1103515245) + 12345) >>> 0;
    return (x >>> 28).toString(16);
  }).join("");
  return {
    sha,
    shortSha: sha.slice(0, 7),
    parents: [],
    authorName: author,
    authorEmail: `${author.split(" ")[0]?.toLowerCase()}@example.com`,
    authorDate: ago(hoursAgo * HOUR),
    summary,
    body: "",
    // Matches the toolbar's "↑2": the two newest commits are only on this computer.
    unpushed: n <= 2,
  };
};

export const history: Commit[] = [
  commit(1, "Add a call-back option to the contact form", "Sam Rivera", 2),
  commit(2, "Make the name field required", "Sam Rivera", 3),
  commit(3, "Update the homepage hero image", "Priya Nair", 26),
  commit(4, "Style guide: add button and link rules", "Jordan Lee", 50),
  commit(5, "Merge branch 'main' into feature/contact-callback", "Sam Rivera", 74),
  commit(6, "Export the blog post list as CSV", "Priya Nair", 98),
  commit(7, "Fix broken links in the footer", "Jordan Lee", 170),
  commit(8, "Rename images to match the style guide", "Sam Rivera", 220),
  commit(9, "Add dark theme colors", "Jordan Lee", 300),
  commit(10, "Import the existing website", "Priya Nair", 500),
];

export const commitFiles: CommitFile[] = [
  { path: "src/contact.html", oldPath: null, kind: "Modified" },
  { path: "src/callback.js", oldPath: null, kind: "Added" },
];

export const branches: BranchList = {
  current: "feature/contact-callback",
  local: [
    {
      name: "feature/contact-callback",
      kind: "Local",
      remote: null,
      upstream: "origin/feature/contact-callback",
      tip: status.branch.tip ?? "",
      isCurrent: true,
      lastCommitDate: ago(2 * HOUR),
    },
    {
      name: "main",
      kind: "Local",
      remote: null,
      upstream: "origin/main",
      tip: "aa".repeat(20),
      isCurrent: false,
      lastCommitDate: ago(26 * HOUR),
    },
  ],
  remoteOnly: [],
};

export const syncState: SyncState = {
  action: { type: "Push", remote: "origin" },
  branch: "feature/contact-callback",
  ahead: 2,
  behind: 0,
  lastFetched: Math.floor((Date.now() - 4 * 60_000) / 1000),
};

export const noOperation: OperationState = { operation: null, conflicts: [], mergeSummary: null };

export const conflictStatus: WorkingDirectoryStatus = {
  branch: { ...status.branch, ahead: 3, behind: 0 },
  files: [
    {
      path: "src/contact.html",
      oldPath: null,
      kind: "Conflicted",
      staged: "None",
      submodule: false,
    },
    { path: "src/callback.js", oldPath: null, kind: "Modified", staged: "Full", submodule: false },
  ],
  hasConflicts: true,
};

export const conflictOperation: OperationState = {
  operation: "Merge",
  conflicts: [{ path: "src/contact.html", markers: 2 }],
  mergeSummary:
    "Merge branch 'feature/contact-callback' of https://git.example.com/acme/company-website",
};

const remote = (
  owner: string,
  name: string,
  description: string,
  isPrivate = true,
): RemoteRepository => ({
  fullName: `${owner}/${name}`,
  owner,
  name,
  description,
  private: isPrivate,
  archived: false,
  cloneUrl: `https://git.example.com/${owner}/${name}.git`,
  sshUrl: `ssh://git@git.example.com:2222/${owner}/${name}.git`,
});

export const remoteRepositories: RemoteRepository[] = [
  remote("acme", "brand-assets", "Logos, fonts and brand guidelines"),
  remote("acme", "company-website", "Company website: pages, styles and images"),
  remote("acme", "employee-handbook", "Policies and onboarding documents"),
  remote("acme", "product-videos", "Product demo videos, stored with Git LFS"),
  remote("acme", "writing-style", "Writing and style guide", false),
  remote("sam", "notes", "Personal notes and scripts"),
];

/** Git LFS file locks (v1.4): one of ours on a changed file, one of a colleague's. */
export const locks = [
  {
    id: "14",
    path: "design/homepage-hero.psd",
    owner: "sam",
    lockedAt: new Date(Date.now() - 2 * 3600_000).toISOString(),
    ours: true,
  },
  {
    id: "15",
    path: "design/brochure-2027.indd",
    owner: "priya",
    lockedAt: new Date(Date.now() - 26 * 3600_000).toISOString(),
    ours: false,
  },
];

/** A design file stored in Git LFS (v1.4 previews): the diff is its pointer. */
export const heroLfsDiff = {
  type: "Lfs",
  old: { oid: "c52f0d630543e6f5eda8432f240153a68fa2ed86b89c1436035d57478e74ac5e", size: 2_811_904 },
  new: { oid: "3727fc1d4560c5c075139889a8ff24812ca6853081b91e7410c02c20f2c0fda3", size: 2_906_112 },
};

export const heroPreview = {
  old: { size: 2_811_904, lfs: true, image: null },
  new: { size: 2_906_112, lfs: true, image: null },
};

/** Forgejo links (v1.4): the branch's pull request and a commit's checks. */
export const branchLink = {
  fullName: "acme/company-website",
  defaultBranch: "main",
  pull: { number: 42, title: "Add a call-back option to the contact form" },
};

export const commitChecks = {
  state: "Failure",
  checks: [
    { context: "build / site (push)", state: "Success", description: "Successful in 48s" },
    { context: "test / links (push)", state: "Failure", description: "Failing after 1m12s" },
  ],
};
