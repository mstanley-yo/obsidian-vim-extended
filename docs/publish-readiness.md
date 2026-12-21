# Publish readiness: personal data, license, release, user docs

Status: implemented 2026-12-20 on develop; not merged, not deployed.

## Problem

The repo is a personal working repo. Publishing it as a community plugin would expose or break these things:

- **Personal paths in the tree.** `YY` (the user's vault folder under `~/`) appears 26 times in 9 tracked files:
  `README.md` (2), `docs/fence-selection.md` (2), `docs/find-highlight-after-search.md` (1), `docs/js-config.md` (5),
  `docs/obsidian-vim-extended.md` (5), `docs/vimrc-support.md` (7), `docs/visual-surround.md` (2),
  `scripts/deploy.mjs:7` (1), `tests/js_config_port_check.test.ts:27` (1).
  `tests/js_config_port_check.test.ts:27` builds `VAULT = join(homedir(), "YY")`, so the test only runs on this
  machine's layout and reads the user's real vimrc.
- **Personal identity in the history.** `manifest.json:7` says `"author": "Stanley Yo"`. All 32 commits on `main`
  and `develop` are authored by `Yo <maximilian.yo@rakuten.com>`. Publishing the history publishes that address
  and the employer domain.
- **No license.** No `LICENSE` file exists in the tree or in any commit (`git log --all -- LICENSE` is empty).
- **No remote.** `git remote -v` is empty. A GitHub release, which community plugins install from, cannot exist yet.
- **No release metadata.** There is no `versions.json`, which Obsidian uses to map each plugin version to its
  `minAppVersion`. Nothing checks that `manifest.json`, `package.json` and the release tag agree.
- **Undocumented internal API.** `src/main.ts` and `src/core/vim_bridge.ts` use `window.CodeMirrorAdapter.Vim`.
  Obsidian does not document it. The plugin also needs Obsidian's own Vim mode on (`app.json` `"vimMode": true`).
  Neither is stated anywhere a user reads. `vim_bridge.ts` already logs a `warnOnce` when the object is missing.
- **Unverified dot-folder read.** `docs/js-config.md` (Risks) says the plan assumes
  `app.vault.adapter.read(".obsidian/vim-extended/init.js")` works and that this is not yet proven.
- **Floating dependency.** `package.json` has `"obsidian": "latest"`. `package-lock.json` pins `1.14.4`, so a fresh
  `npm install` from the lock is stable, but the declared range is not.
- **Developer-only README.** `README.md` mixes the feature list with a 13-item manual checklist written for this
  vault (`~/YY/.obsidian.vimrc`, "Replaces `obsidian-vimrc-support`"). A new user has no install steps, no
  requirements and no `init.js` guide.
- **Stale metadata.** `manifest.json:5` describes only three features. Every `docs/*.md` status line says
  `not merged, not deployed`, but `main` already contains all develop commits up to `9ddcbd5` (`git log main..develop`
  lists only that one commit), so the lines are wrong.

Reference case: `docs/js-config.md` Risks and `tests/js_config_port_check.test.ts` are the two places the vault path
is hard-coded for real behaviour. Both are covered below.

Facts checked that the request did not state:

- The port-check test differs by branch. On `main` (`801de8a`) it hard-codes `/Users/maximilian.yo/YY/.obsidian.vimrc`
  at line 15. On `develop` (`9ddcbd5`, the only commit not on `main`) it uses `join(homedir(), "YY")` at line 27.
  Merging `develop` brings the `homedir` version to `main`, so both forms must be removed before publishing.
- The `develop` worktree is clean (`git status` is empty) and sits at `9ddcbd5`.
- `main.ts` reads the vault files through `this.app.vault.adapter` in two places (lines 45, 52). The plugin already
  loads its own `data.json` with `this.loadData()`, which goes through the same adapter under
  `.obsidian/plugins/<id>/`. That is evidence the adapter reads dot folders, but not proof for `init.js`.
- The code imports no Node or Electron module (`grep` for `fs`, `path`, `electron` in `src/` is empty).
  `isDesktopOnly: false` is therefore possible, but mobile has never been run.

## Requirement

1. No personal data in the tracked tree: no vault paths, no real names other than the one the user confirms, no
   employer address.
2. A license file the user chooses.
3. A release that a user can install from GitHub without a build step: `main.js`, `manifest.json` and
   `styles.css` attached to tag `0.1.0`, plus a `versions.json`.
4. A user README that explains what the plugin does, what it needs (Obsidian Vim mode on, the internal
   `CodeMirrorAdapter` dependency, `obsidian-vimrc-support` off), how to install, and where the settings are.
5. A separate `init.js` user guide. `docs/js-config.md` stays as the design record.
6. The developer checklist moves out of the README into `CONTRIBUTING.md`.
7. The dot-folder read is checked, and the result is written down.
8. Versions cannot drift: one test fails if `manifest.json`, `package.json` and `versions.json` disagree.
9. No release, no push and no repo creation happen without the user's explicit go-ahead.

## Design

The change is mostly documentation and configuration. Code changes are kept to the two scripts and one test.
Nothing in `src/` changes except the manifest description, which is not code.

### Ownership and layers

There are three owners, and each has one job:

- **Packaging** (`package.json`, `manifest.json`, `versions.json`, `scripts/deploy.mjs`): what gets built and where
  it goes. `deploy.mjs` copies three files to a directory it is given; it never guesses one.
- **Consistency check** (`tests/version_consistency.test.ts`): one test that reads the three version sources and
  fails on disagreement. It does not build or release anything.
- **Documentation** (`README.md`, `CONTRIBUTING.md`, `docs/init-js-guide.md`, `docs/*.md`): user-facing text and
  developer text are split. Design records keep their content and lose the personal paths.

### Paths: no default that names a person

- `scripts/deploy.mjs`: the default `join(homedir(), "YY", ...)` is removed. The script requires
  `VIM_EXTENDED_DEPLOY_DIR`. If it is unset, it prints one line naming the variable and exits with code 1.
- `tests/js_config_port_check.test.ts`: the vault is read from `VIM_EXTENDED_TEST_VAULT`. If unset, the suite is
  skipped, as it is today when the files are missing. The test keeps the same `describe.skipIf` shape.
- Docs: every `~/YY/` becomes `<vault>/`. Examples that need a real vault say "your vault folder". The two
  test-environment variables are documented in `CONTRIBUTING.md` only.

Two sites read an environment variable, so no shared helper is added. A helper for two one-line reads would be a
layer with no second user.

### License

`LICENSE` is added at the repo root: the standard MIT text with `Copyright (c) 2026 Stanley Yo`. `package.json`
gets `"license": "MIT"`. `private: true` stays in `package.json`, since the package is not published to npm.

### Author and history

Decided in the grill: every commit on `main` and `develop` is rewritten to `Stanley Yo <mstanley.yo@gmail.com>`,
both author and committer, and the content of every commit is scrubbed of personal strings.

- **Identity.** `git-filter-repo --mailmap` maps `Yo <maximilian.yo@rakuten.com>` to the new identity. The same
  identity is set in this repo's local config (`git config user.name "Stanley Yo"`,
  `git config user.email mstanley.yo@gmail.com`), which is shared by all worktrees and applies to future commits.
- **Content.** Nine commits contain the vault path in their diffs (`git log --all -p` finds 29 lines). The rewrite
  uses `git-filter-repo --replace-text` with these literal replacements, applied to every commit:
  - `~/YY` -> `<vault>`
  - `/Users/maximilian.yo/YY` -> `<vault>`
  - `join(homedir(), "YY")` -> `join(homedir(), "<vault>")` (old test versions; never run again)

  Commit messages contain none of these strings (checked: 0 matches). Nothing else is replaced. `Stanley Yo`
  stays in the manifest by design.
- **Scope.** The rewrite changes the hashes of every commit on `main` and `develop`. This is an explicit
  exception to the git-flow rule that `main` is not edited in implementation. It is authorized by the grill
  answer and is local only (there is no remote).
- **Procedure (Phase 3).** The rewrite runs in a fresh mirror clone, not in the worktrees:
  1. Save a backup bundle outside the repo: `git bundle create <backup-dir>/vim-extended-pre-rewrite.bundle --all`,
     and check it with `git bundle verify`.
  2. In a fresh `git clone --mirror`, run `git filter-repo --mailmap <file> --replace-text <file>` on the
     `main` and `develop` branches only. Stash refs (none exist) and tags (none exist) are not touched.
  3. Verify in the mirror: every commit has the new author and committer; the grep in Tests finds nothing;
     the commit count per branch equals the original count.
  4. Bring the rewritten commits in under a temporary namespace (`git fetch <mirror> '+refs/heads/*:refs/rewritten/*'`;
     git refuses to fetch straight into a branch checked out in a worktree). Then move the branches with
     `git update-ref refs/heads/main <sha>` and `refs/heads/develop <sha>`, using the SHAs from the mirror, and
     delete `refs/rewritten/*`. Both worktrees must be clean first. Each worktree then runs `git reset --keep`
     on its own branch.
  5. Only after that, the implementation commits are made on `develop` with the new identity.

  The backup bundle is the rollback: `git clone <backup-dir>/vim-extended-pre-rewrite.bundle` restores the old state.

### Release metadata

- `versions.json`: one entry, `{ "0.1.0": "1.4.0" }`. The `@since` check (Phase 3) covered every typed Obsidian
  import and the methods the code calls. The highest tag found is 0.14.8 (`Component.registerDomEvent`), so no
  API is newer than the current `minAppVersion`. `1.4.0` stays: it is the floor already in the manifest, and it
  is not lowered because the plugin has never been run on a version below the one it was developed on. Lowering
  the floor is a claim that is not tested.
- `app.commands.executeCommandById` is used by the motions and by `vim.obsidian.command`. It has no entry in the
  public typings (`src/features/obsidian_motions/obsidian_motions.ts:59` casts `app` to reach it), so it is listed
  with the other internals in the README.
- `package.json` `devDependencies.obsidian`: `"1.14.4"`, exact. It matches the lockfile. Upgrades become an
  explicit edit.
- `manifest.json` `description`: rewritten to list the features that exist now (page-wide f/t search, visual
  surround, relative line numbers, yank highlight, vimrc and JS config, status bar). Under 250 characters, no
  trailing marketing words.
- The release is a GitHub release tagged `0.1.0` with `main.js`, `manifest.json` and `styles.css` attached. The
  steps are in `CONTRIBUTING.md`. Creating the repo and the release is outward-facing, so it is not done by this
  work (see Rollout).

### Version consistency test

`tests/version_consistency.test.ts` reads `manifest.json`, `package.json` and `versions.json`. It asserts:

- `manifest.version === package.json.version`
- `versions.json[manifest.version] === manifest.minAppVersion`

It runs under the existing `vitest run`. No script, no fixture.

### Dot-folder read check

The plan keeps `app.vault.adapter` for `init.js`, as designed in `docs/js-config.md`. The check has two parts.

1. **Code-level, automated:** the plugin already reads `.obsidian/plugins/<id>/data.json` through this adapter
   (`loadData`), which is a dot-folder read. The check is recorded in `docs/js-config.md`, not re-run.
2. **Vault-level, manual:** create a fresh vault folder, put `.obsidian/vim-extended/init.js` in it with one
   `vim.keymap.set` line, install the built plugin, open the vault, restart, and press the mapped key. This needs
   the Obsidian GUI, which this work cannot drive. It is a Rollout step.

If the manual check fails, the fallback from `docs/js-config.md` (Node `fs` through
`FileSystemAdapter.getBasePath()`, desktop only) is a new design. It is not built here.

### Desktop only

`manifest.json` gets `"isDesktopOnly": true`. The code path does not use Node or Electron, so mobile is not
blocked by the code, but it has never been run. The README states that the plugin is desktop only and that mobile
support is not offered. Lifting the flag later is a one-line change once mobile has been tested.

### Requirements and internals in the README

The README states:

- Obsidian Vim mode must be on (Settings -> Editor -> Vim key bindings).
- `obsidian-vimrc-support` must be off when this plugin is on (both double every mapping).
- The plugin reads `window.CodeMirrorAdapter.Vim` and calls `app.commands.executeCommandById`. Both are
  undocumented Obsidian objects. If a future Obsidian update removes the first, the existing `warnOnce` in
  `vim_bridge.ts` reports it and key mapping stops. The second is used by the motions and `vim.obsidian.command`.

The README does not promise compatibility with Obsidian versions it was not tested on.

### What is deliberately not built

- **Reload-config command.** Re-running `init.js` in place would leave mappings from the old file active,
  because the engine has no unmap-by-owner. That needs its own design. Restart is the documented path, as it is
  in `docs/js-config.md`. Deferred; recorded in the user guide as "restart Obsidian".
- **`vim.opt` reads.** The engine has no option getters (`docs/js-config.md` says so). Adding them is an engine
  change with no caller in the shipped configs. Deferred.

Both are optional items in the request. They are not needed for the publish, and each needs more design than
the rest of this work combined.

### Docs split

| File | Audience | Content |
|---|---|---|
| `README.md` | New user | What it is, requirements, install from release, settings, feature list, link to the guide, trust note |
| `docs/init-js-guide.md` | User who writes `init.js` | Location, load order, `require`, the `vim` API table, one worked example, errors, restart step, trust |
| `CONTRIBUTING.md` | Developer | `npm` scripts, env vars, the 13-item manual checklist (moved), release steps, the version test |
| `docs/*.md` (design records) | Developer | Unchanged content, personal paths scrubbed to `<vault>/`, status lines corrected |

The 13-item checklist moves to `CONTRIBUTING.md` unchanged except for paths.

### Status lines

All nine `docs/*.md` status lines say `not merged, not deployed`. `main` contains every develop commit except
`9ddcbd5`, so those lines are wrong for the nine docs. Each line becomes `implemented <date> on develop and
merged to main; not released`, with the original date kept. `docs/hidden-cell-char-search.md` keeps its note
about the vault check.

## Files

Changed (existing):

```
README.md                          rewritten: user README
manifest.json                      description rewritten; author per decision
package.json                       "obsidian" pinned to 1.14.4; "license" field added
scripts/deploy.mjs                 requires VIM_EXTENDED_DEPLOY_DIR; no default
tests/js_config_port_check.test.ts VAULT from VIM_EXTENDED_TEST_VAULT; skipped when unset
docs/*.md (9 files)                status lines corrected; ~/YY/ -> <vault>/ in the 6 docs that contain it
docs/js-config.md                  Risks section: dot-folder check result recorded
```

Added:

```
LICENSE                            license text per decision
versions.json                      { "0.1.0": "<minAppVersion>" }
CONTRIBUTING.md                    developer guide, checklist, release steps, env vars
docs/init-js-guide.md              user guide for init.js
tests/version_consistency.test.ts  version agreement test (one test, no helper)
```

No file in `src/` changes. No new class.

## Tests

- `tests/version_consistency.test.ts`: the two assertions above. Fails on a bad bump.
- `npm run deploy` with `VIM_EXTENDED_DEPLOY_DIR` unset: exits 1 with the variable name in the message. Checked by
  running the script; no test file needed for a one-line guard.
- `npm run deploy` with `VIM_EXTENDED_DEPLOY_DIR` set to a fresh temp folder: copies the three files. Run once
  and the temp folder deleted.
- `tests/js_config_port_check.test.ts`: still passes when `VIM_EXTENDED_TEST_VAULT` is unset (skipped). When set
  to the user's vault, it runs as before. Only the first case is automated here.
- `npm test`, `npm run lint`, `npm run build` all green.
- Grep check on the tree: `git grep -n "YY\|maximilian\|rakuten"` finds nothing after the change.
  `package-lock.json` is excluded from the grep.
- Grep check on history, run on the rewritten mirror: `git log --all -p | grep -E "YY|maximilian|rakuten"` finds
  nothing that is personal. `Stanley Yo` is allowed (manifest and LICENSE).
- Identity check: `git log --all --format='%an <%ae> / %cn <%ce>' | sort -u` prints exactly one line,
  `Stanley Yo <mstanley.yo@gmail.com> / Stanley Yo <mstanley.yo@gmail.com>`.
- Commit count per branch before and after the rewrite is equal.
- Dot-folder read: manual Obsidian check in a fresh vault (Rollout step 3). Not automated.

## Rollout

1. Phase 3 (this work), in order:
   a. Back up and rewrite history as described in "Author and history" (bundle first, mirror clone, then the
      local branches). This is the one step that edits `main`, as the grill answer authorizes.
   b. Set the local git identity to `Stanley Yo <mstanley.yo@gmail.com>`.
   c. Make the implementation edits and commits on `develop` with the new identity. No push, no merge to `main`,
      no tag, no GitHub repo, no release.
2. User: create the GitHub repo (default name `vim-extended`, private at first) and tell this work which account
   owns it. Creating a repo is outward-facing; it is not done by this work.
3. User: run the dot-folder check in a fresh vault (steps in `CONTRIBUTING.md`). Until it passes, the `init.js`
   feature is not claimed as working in the README.
4. User: when ready to go public, make the repo public, merge `develop` into `main` (`--no-ff`), tag `0.1.0`, and
   create the GitHub release with `main.js`, `manifest.json` and `styles.css` attached.
5. User: submit the plugin to the community list. Out of scope here.

Rollback: until step 2, `git clone <backup-dir>/vim-extended-pre-rewrite.bundle` restores the pre-rewrite
history, and the implementation commits can be reset on `develop`. Once the repo is pushed or the release is
created, this work cannot take it back.

## Decisions

| Question | Decision | Why |
|---|---|---|
| Git history | Rewrite author and committer on `main` and `develop` to `Stanley Yo <mstanley.yo@gmail.com>`, and scrub vault paths from every commit's content | User choice. Keeps one repo with its history, and removes the work email and vault paths from it. Backup bundle gives a rollback. |
| Content scrub scope | Replace `~/YY`, `/Users/maximilian.yo/YY` and `join(homedir(), "YY")` in all commits; commit messages checked, none to change | 9 commits contain these strings in diffs; author-only rewrite would leave them public. |
| License | MIT, `Copyright (c) 2026 Stanley Yo` | User choice. Standard for Obsidian plugins; compatible with the MIT dependency. |
| Author name | "Stanley Yo" in `manifest.json` and LICENSE | User choice; matches the name already in the manifest. |
| Repo | Private until ready; default name `vim-extended`; account still needed at rollout step 2 | User choice. Community list needs it public, so the switch is a rollout step. |
| Desktop only | `"isDesktopOnly": true` | Mobile never run. Honest manifest; lifts later with one line. |
| Design records | Keep all nine `docs/*.md` in the repo, scrubbed; status lines corrected | User choice. They record why the code is shaped as it is. |
| Reload-config command | Not built | Needs unmap-by-owner in the engine, which is its own design. Restart stays the documented path. |
| `vim.opt` reads | Not built | Engine has no option getters; no shipped config needs them. |
| Minimum Obsidian version | `1.4.0` unless the `@since` check in Phase 3 finds a later API | Decided from the code, not asked. |

## Deviations found during implementation

- **Replacement rule missing.** The first rewrite left one `join(homedir(), "YY", ...)` (an older `deploy.mjs`),
  because the rule matched only `join(homedir(), "YY")`. The mirror was rebuilt with a `"YY"` rule. Zero matches
  after that.
- **Reset after moving branches.** Moving the branch refs before `git reset --keep` meant git saw no difference,
  so the old file contents stayed in the working tree. Every differing line was a personal string (checked), and
  `git checkout -- .` on tracked files restored the rewritten tree. Procedure step 4 should reset before moving
  or use `checkout` directly.
- **minAppVersion.** The highest `@since` tag found is 0.14.8, below the current `1.4.0`. The earlier text said to
  set the value to the highest tag, which contradicted the decision table. `1.4.0` stays.
- **Internal API.** `app.commands.executeCommandById` was missing from the first draft. It is now in the README.
- **Not run.** The dot-folder check (`CONTRIBUTING.md`) and the 13-item manual checklist need the Obsidian GUI.
  They are not verified here.

## Open questions

None.
