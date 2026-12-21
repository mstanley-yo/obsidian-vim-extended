# JS config: .obsidian/vim-extended/init.js

Status: implemented 2026-12-20 on develop and merged to main; not released.

## Problem

The user's Vim bindings live in `<vault>/.obsidian.vimrc` (vimscript, 201 lines). They want a config that is
easier to write and extend than vimscript, with no extra interpreter in the plugin.

Facts found in the code and the vault that shape the design:

- The vimrc is about 200 lines, and about 150 of them are one pattern repeated: 7 surround keys (`g\``, `g[`,
  `g"`, `g'`, `g(`, `g{`, `g<`) times 14 text objects, each an `nnoremap` with `ci...<C-r>"...<Esc>`
  (`<vault>/.obsidian.vimrc:40-200`). In JS that is one loop.
- `VimrcLoader` (`src/core/vimrc_loader.ts`) reads the file with `app.vault.adapter.read`, runs each line through
  `VimEngine.handleEx`, and reports errors per line. The JS config loader sits beside it with the same shape.
- `VimEngine` (`src/core/vim_engine.ts`) is the only code that calls `window.CodeMirrorAdapter.Vim`. It has
  `handleEx`, `defineEx`, `defineOption`, `defineMotion`, `defineAction`, `unmap`. It has no non-recursive
  mapping from a JS argument list yet (`VimApi.noremap` is not typed), and no way to map a key to an action in a
  given mode (`VimApi.mapCommand` takes only `context: "visual"`).
- The vault config folder `<vault>/.obsidian/` exists and holds `plugins/`, `snippets/` and JSON settings.
  `<vault>/.obsidian/vim-extended/` does not exist yet.
- `<vault>/.obsidian/plugins/vim-extended/` is the plugin folder: `deploy` overwrites `main.js`, `manifest.json`,
  `styles.css` there, and uninstalling the plugin deletes the whole folder. A config placed there would be lost
  on uninstall, so the config goes in the vault config folder instead.
- Obsidian runs JavaScript natively. It runs no TypeScript, so a `.ts` config would need its own compile step.
  This design takes `.js` only.

## Requirement

1. A file `init.js` in `<vault>/.obsidian/vim-extended/` is run at startup, after the vimrc has run.
   `require("name")` loads `name.js` from the same folder. `require("a/b")` loads `a/b.js`.
2. A `vim` object with what bindings need:
   - `vim.keymap.set(mode, lhs, rhs)`: `mode` is `"n"`, `"i"`, `"v"` or an array of them. `rhs` is an Ex string or
     a JS function. Non-recursive, as in nvim.
   - `vim.opt.<name> = value`: any option the engine knows (`clipboard`, `tabstop`, ...), set through the same
     code path as `set name=value`.
   - `vim.cmd("<ex line>")`: runs one Ex line, as the vimrc does.
   - `vim.obsidian.command("<command id>")`: runs an Obsidian command by id.
3. An error is reported with the file name and line, and does not stop the plugin. The mappings defined before
   the error stay in place.
4. The vimrc keeps working unchanged. Nothing is removed during migration.
5. No new settings. The folder is fixed. No new dependency.

## Design

### Layers

```
main.ts                             composition; startVim runs vimrc, then init.js
  -> js_config/JsConfigLoader       once per session: read files, run init.js, collect errors
       -> js_config/JsModuleSource  reads init.js and the modules it requires (async, up front)
       -> js_config/JsRequire       builds the require() function from the source map
       -> js_config/VimJsApi        builds the `vim` object; calls VimEngine and the command host
            -> js_config/VimOptProxy   Proxy for vim.opt: set trap runs `set name=value`
  -> core/VimEngine                 (extended) noremap; the rest unchanged
```

The JS config layer knows nothing about CodeMirror; the Vim layer knows nothing about the config. `VimJsApi` is
the only place where they meet.

### Why reads happen up front

`require` must return synchronously; the vault adapter's `read` is asynchronous. `JsModuleSource` reads
`init.js` first, scans its text with a static pattern for `require("...")` and `require('...')`, reads each
named module, and repeats for those. The result is a map from module name to source. `JsRequire` answers from
that map and caches evaluated modules, so each module runs once.

Consequence: `require(variable)` with a computed name is not supported. It is not in the map, so it throws
`module "x" not found in .obsidian/vim-extended`.

### Running a file

Each file is evaluated with `new Function("vim", "require", "module", "exports", source + "\n//# sourceURL=" + path)`.
The `sourceURL` suffix makes the engine report `path:line:column` in stack traces, which is how an error gets its
file and line. The `module.exports` object is returned to `require`, CommonJS-style.

Trust: the same as before. This runs arbitrary code with full plugin access. It is for the user's own vault. The
previous `jsfile` path was dropped for this reason; the config is the same trust level, chosen on purpose.

### JsConfigLoader

- `load()`: once per session, like `VimrcLoader`. Returns `false` until an editor is open (the engine needs an
  adapter). If `init.js` does not exist, it returns `true` and does nothing.
- Order inside one run: read sources, build the `vim` object, run `init.js` with `require`.
- Errors: an exception ends the run for that file. The error is recorded as `{file, line, message}` and reported
  through `onErrors`, like the vimrc. Mappings defined before the error stay.

### VimJsApi

- `keymap.set(mode, lhs, rhs)`: maps `"n"`, `"i"`, `"v"` to `"normal"`, `"insert"`, `"visual"`.
  - string `rhs`: `engine.mapNonRecursive(adapter, lhs, rhs, mode)`, which runs `nnoremap`/`inoremap`/`vnoremap lhs rhs`
    through `handleEx`, the path the vimrc already uses. The engine's own `noremap` API is not used: it does not
    create mappings for keys missing from its default map.
  - function `rhs`: `engine.defineAction` with a generated name (`jsMap_1`, `jsMap_2`, ...) that calls the function,
    then the key is mapped to that action with `engine.mapAction(lhs, name, mode)`. Works in normal, visual and
    insert mode: the engine maps actions per context, as it does for its own `<Ins>` key.
- `cmd(line)`: `engine.handleEx(activeAdapter, line)`. An engine error throws into the caller's stack.
- `obsidian.command(id)`: calls the command host (`app.commands.executeCommandById`, cast as in
  `obsidian_motions.ts`) and returns its boolean.
- `opt`: a `VimOptProxy`. Setting `vim.opt.name = value` runs `set name=value`; `true` runs `set name` and `false`
  runs `set noname`, as Vim requires for boolean options.
  Reading returns `undefined`: the engine has no getters for options yet, and the migration does not need them.

### Decisions already made

- Config language: JavaScript (`init.js`). No Lua, no TypeScript; no interpreter or new dependency.
- The config folder is `<vault>/.obsidian/vim-extended/`, fixed, not a setting.
- `init.js` runs after the vimrc. A mapping defined in both is the JS one, since it runs last.
- Trust: full access, same as `jsfile` had. The user's own vault only.
- `keymap.set` is non-recursive by default.
- `require` is static: only string literals are found.
- Only `.js` files. A `.ts` file is not loaded.
- Insert-mode function mappings are supported (decision from the grill). A function runs for each key of a
  multi-key insert mapping, so a `jk`-style mapping is tested explicitly.

## Files (one class per file, snake_case)

```
src/js_config/js_module_source.ts     JsModuleSource (up-front reads, static require scan, name checks)
src/js_config/js_require.ts           JsRequire (require function over the source map, module cache)
src/js_config/js_runner.ts            JsRunner (evaluates one file with sourceURL, returns exports)
src/js_config/vim_js_api.ts           VimJsApi (the vim object: keymap, cmd, obsidian)
src/js_config/vim_opt_proxy.ts        VimOptProxy (Proxy for vim.opt)
src/js_config/js_config_loader.ts     JsConfigLoader (once per session, error collection)
src/js_config/js_config_error.ts      JsConfigError (file, line, message)
src/js_config/js_config_types.ts      ObsidianCommandHost (interface only)
src/core/vim_engine.ts                (extended) registerAction, mapAction, mapNonRecursive
src/core/vim_types.ts                 (extended) Ex, option, map types; mapCommand context "insert" 
src/main.ts                           (wired) JsConfigLoader after VimrcLoader in startVim
```

`js_config_types.ts` holds only types and is used by several files in `js_config/`. It has no logic, so it is not a
class. A type used by one file alone stays in that file.

## Tests

- `JsRunner`: a file runs and returns `module.exports`; a thrown error carries the file path and line; `require`
  is passed in.
- `JsModuleSource`: `require("a")`, `require('a/b')` and nested requires are found; `..`, absolute paths and
  backslashes are rejected; a missing module gives the not-found error; a computed `require(x)` is not found.
- `JsRequire`: a module runs once and its exports are cached; a cycle returns the partial exports, as in CommonJS.
- `VimJsApi` with a fake engine: a mode array maps to each mode; a function `rhs` is passed to `defineAction`;
  `vim.opt.tabstop = 2` calls `cmd("set tabstop=2")`; `vim.opt.flag = true` sends `1`; `obsidian.command` calls
  the host.
- `JsConfigLoader`: no folder is a no-op; an error in the middle is reported with file and line, and the earlier
  mappings still run; runs once; waits for an editor.
- Integration with the real CodeMirror-Vim engine (jsdom, same setup as `vimrc_integration.test.ts`): an
  `init.js` that loops over the surround keys produces the same document as the vimrc lines for two sample cases
  (`g"iw` and `g(iw` on a word); a function `rhs` runs and edits the document.
- Port check: load the user's real `.obsidian.vimrc` and the ported `init.js` into two editors and assert the same
  surround result for every key and text object in the table. Read-only; skipped when the vault files are absent,
  so CI still passes.
- Manual in Obsidian (cannot be driven headless): create `init.js`, restart, check that an error shows the file and
  line, and that `require` finds a sibling module. Confirm that `app.vault.adapter.read` returns dot-folder files
  (see Risks).

## Risks and checks

- **Adapter and dot folders.** The plan assumes `app.vault.adapter.read(".obsidian/vim-extended/init.js")` works.
  Code-level evidence (publish-readiness work, 2026-12-20): the plugin's own `loadData()` / `saveData()` read and
  write `.obsidian/plugins/<id>/data.json` through the same adapter, so dot-folder reads work for that path. The
  vault-level check for `init.js` could not be run from the development environment (it needs the Obsidian GUI);
  it is a manual step in `CONTRIBUTING.md`. Until that step passes, the README does not claim `init.js` works. If
  it fails, the fallback is Node `fs` through `FileSystemAdapter.getBasePath()`, which is desktop only.
- **Trust.** Config code can do anything the plugin can. A shared or downloaded `init.js` is code execution.
  Documented in the README.

## Rollout

1. Nothing is deployed by this work. The user merges to `main` and runs `npm run deploy` as before.
2. The user creates `<vault>/.obsidian/vim-extended/init.js` by porting the vimrc. The vimrc stays until the JS
   config is checked in Obsidian.
3. Restart Obsidian (config is read once per session, as the vimrc is).
4. When the port is verified, delete the vimrc lines that the JS config replaces; the vimrc file can stay.
5. No migration code: the vimrc still loads and `init.js` is new.

## Decisions (from the grill)

| Question | Decision | Why |
|---|---|---|
| Insert-mode function mappings | Accepted, same as normal and visual | The engine maps actions per context (`index.cjs:137`), so it is possible without patching the engine. |

## Open questions

None.
