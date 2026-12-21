# Visual surround: g[ g" g' g( g{ g< and g` in the plugin

Status: implemented 2026-11-04 on develop and merged to main; not released.

## Problem

The user's `<vault>/.obsidian.vimrc` wraps a visual selection with a delimiter pair through six visual mappings
(lines 47, 73, 100, 127, 154, 181), each of the form `<Esc>`>a<close><Esc>`<i<open><Esc>`:

```
vnoremap g[ <Esc>`>a]]<Esc>`<i[[<Esc>     " wiki link [[ ]]
vnoremap g" <Esc>`>a"<Esc>`<i"<Esc>
vnoremap g' <Esc>`>`<Esc>`<i'<Esc>       " see below: the closing quote is missing
vnoremap g( <Esc>`>a)<Esc>`<i(<Esc>
vnoremap g{ <Esc>`>a}<Esc>`<i{<Esc>
vnoremap g< <Esc>`>a><Esc>`<i<<Esc>
```

These are text-based: they move to the `>` mark and `<` mark and insert there. On a linewise (`V`) selection,
and on a selection over several lines, the marks give the wrong positions. The `g`` key was already moved into the
plugin (the visual `g`` line is gone from the vimrc) to fix exactly this, and the user asked for the same for the six
mappings above.

Facts checked in the code and files:

- `g'` (line 100) is `<Esc>`>`<Esc>`<i'<Esc>`: it inserts only the opening quote. The other five insert the closing
  delimiter with `a`. This is a bug in the vimrc, and the plugin version must insert both quotes.
- `g[` wraps with `[[` and `]]` (a wiki link), not `[` and `]`.
- The vendored engine has no default for any of the six visual keys (`node_modules/@replit/codemirror-vim`), so
  the plugin owns them without a conflict.
- The normal-mode mappings in the vimrc (`g<delim>iw`, `g<delim>as`, ... lines 20-206) are text-object mappings,
  not visual ones. They stay in the vimrc.
- The plugin already has the mechanism: `VimBridge.registerVisualAction(keys, handler)` (one key per call), the
  action captures the selection ranges and the `linewise` flag, exits visual mode, and calls the handler. See
  `docs/fence-selection.md`.
- Current plugin code: `FenceSelectionPlanner` chooses `CodeFence` (linewise or multi-line) or `InlineWrap`
  (single charwise line), with `g`` only.

## Requirement

1. Each of the six keys (g[ g" g' g( g{ g<) and g`, in visual mode, wraps the selection with its own delimiter pair
   through the plugin. The vimrc visual lines can then be removed.
2. Single charwise line: wrap inline with that pair, caret on the opening delimiter (as today).
3. Linewise (V) or multi-line selections: the wrap applies to the whole selected lines, not to the mark positions.
   The result is correct for every key (the user's requirement).
4. g` keeps its fence for linewise and multi-line selections (decided in `docs/fence-selection.md`).
5. The g' mapping inserts both quotes.
6. The normal-mode vimrc mappings are not changed.

## Design

### The surround table is data

One table in one file lists the keys, the inline pair, and the optional block pair. Adding or changing a key is a
one-line change in one place; there is no per-key class.

```ts
interface Surround {
  key: string;             // visual key, e.g. "g\""
  open: string;            // inline opening delimiter
  close: string;           // inline closing delimiter
  /** How a linewise or multi-line selection is wrapped (single charwise lines always use open/close). */
  multiline: "region" | "lines" | "block";
  /** block only: the lines put above the first and below the last selected line. */
  block?: { open: string; close: string };
}
```

| key | inline | multi-line / linewise |
|-----|--------|-----------------------|
| g` | `` ` `` ... `` ` `` | `block`: ```` ``` ```` lines above and below |
| g" | `"` ... `"` | `region`: one pair around the whole region |
| g' | `'` ... `'` | `region` |
| g( | `(` ... `)` | `region` |
| g{ | `{` ... `}` | `region` |
| g< | `<` ... `>` | `region` |
| g[ | `[[` ... `]]` | `lines`: each line gets its own pair; the selected part only; blank lines skipped |

The table is fixed in code. A user setting for keys is not part of this design (see Decisions).

### Who owns what

| Class | Owns | Pure |
|-------|------|------|
| `SelectionLines` (existing) | the line span a selection covers | yes |
| `SurroundRegion` (new) | the character region a wrap covers: charwise selection as selected; linewise selection as the first line's start to the last line's end | yes |
| `InlineWrap` (generalised) | the edit that inserts `open` before the region and `close` after it; caret on `open` | yes |
| `CodeFence` (generalised) | the edit that puts `block.open` above the first line and `block.close` below the last line, indentation copied from the first line; caret on the first content line | yes |
| `PerLineWrap` (new) | the edit that wraps each line of a span in its own pair: for a charwise selection only the selected part of each line, for linewise the whole line; blank parts are skipped; caret on the first wrap's opening | yes |
| `SurroundPlanner` (replaces `FenceSelectionPlanner`) | chooses the edit from the table entry and the selection: single charwise line gives InlineWrap; linewise or multi-line gives CodeFence (`block`), PerLineWrap (`lines`) or InlineWrap over the SurroundRegion (`region`) | yes |
| `VisualSurroundFeature` (replaces `FenceSelectionFeature`) | registers every key of the table with the bridge, dispatches the edit | no (view) |
| `VimBridge.registerVisualAction` (existing) | the engine action and exit from visual mode | no (engine) |

### Multi-line and linewise

- `region` keys (`"`, `'`, `(`, `{`, `<`): one pair around the whole region: the opening delimiter before the first
  selected line's start, the closing one after the last selected line's end. Decided (open question 1 of the draft).
- `lines` key (`[[`/`]]`): each line of the selection gets its own pair. A charwise selection wraps only the selected
  part of each line; a linewise selection wraps whole lines. Blank parts are skipped, since `[[]]` links nothing.
  Decided by the user (open question 2 and its follow-up).
- `block` key (g`): the fence, as decided in `docs/fence-selection.md`.

Single charwise line: every key gives the inline pair around the selection, as today.

### Caret

Inline: on the opening delimiter (as the vimrc's `<i` leaves it). Block: first content line (decided for the fence).

### Feature and settings

One feature, one settings toggle: `visualSurround` (replaces `fenceSelection`). The key `fenceSelection` in saved
settings is unused after this change, and `mergeSettings` falls back to the default for the new key.

### State, idempotency, failure

- Stateless, as the fence feature is. Each press builds one edit from the current selection.
- A key that is off (feature disabled) does nothing, as today.
- Pressing a surround key on text already wrapped wraps again; it is not special-cased.

## Files

One class per file. The fence files are generalised and renamed; no new class is added without a reason.

```
src/features/visual_surround/surround.ts               new   Surround (interface, type only)
src/features/visual_surround/surround_table.ts         new   SURROUNDS (data)
src/features/visual_surround/surround_region.ts        new   SurroundRegion
src/features/visual_surround/per_line_wrap.ts            new   PerLineWrap
src/features/visual_surround/surround_planner.ts        new   SurroundPlanner (replaces FenceSelectionPlanner)
src/features/visual_surround/visual_surround_feature.ts new   VisualSurroundFeature (replaces FenceSelectionFeature)
src/features/visual_surround/inline_wrap.ts            moved+edit  InlineWrap(open, close)
src/features/visual_surround/code_fence.ts             moved+edit  CodeFence(block)
src/features/visual_surround/selection_lines.ts        moved      SelectionLines
src/features/visual_surround/line_span.ts              moved      LineSpan
src/features/visual_surround/selection_edit.ts         moved      SelectionEdit
src/core/feature.ts                                    edit  FeatureId "fenceSelection" -> "visualSurround"
src/settings/vim_extended_settings.ts                  edit  default
src/settings/vim_extended_setting_tab.ts               edit  label
src/main.ts                                            edit  feature
tests/surround_region.test.ts                          new
tests/inline_wrap.test.ts                              new
tests/code_fence.test.ts                               new   (fence cases moved from the planner test)
tests/per_line_wrap.test.ts                            new   selected part, whole lines, blank lines skipped
tests/surround_planner.test.ts                         new   per-key cases
tests/visual_surround_integration.test.ts              new   real engine, every key
README.md, docs/obsidian-vim-extended.md               edit  feature line, checklist
```

The `src/features/fence_selection/` folder and its files are renamed to `visual_surround/`. The fence design
(`docs/fence-selection.md`) is superseded by this doc for the file layout; its behaviour for g` is unchanged.

## Tests

- `SurroundRegion`: charwise as selected; linewise over two lines covers from the first line's start to the last
  line's end; linewise on one line covers the whole line; empty selection.
- `InlineWrap`: each delimiter pair (including `[[`/`]]`); caret on the opening delimiter; single-line wrap of the
  region.
- `CodeFence`: block pair above/below; indentation copied; end of document; caret.
- `PerLineWrap`: charwise selection over three lines wraps the first line from the selection start, the middle line
  whole and the last line up to the selection end; a linewise selection wraps whole lines; blank lines are skipped;
  caret on the first wrap.
- `SurroundPlanner`: every key of the table, single charwise line (inline), linewise single line (block for g`,
  inline for `region`, per-line for `lines`), multi-line (block for g`, region for the `region` keys, per-line for g[).
- g' inserts both quotes (regression for the vimrc bug).
- Integration (real engine, jsdom): every key pressed in visual mode on a charwise single line, and on a linewise
  selection over two lines. This checks that the engine's key notation accepts `g<` and `g[` as written (`<` in a
  mapping key is special notation in Vim; the test shows whether the plugin's key string works).
- Settings: the single toggle turns all keys off together.
- `npm test`, `npm run lint`, `npm run build` clean.

## Rollout

- Merge to `main` is not a deploy. Deploy is `npm run deploy`, then reload Obsidian.
- The user checks each key in the vault, then removes visual lines 47, 73, 100, 127, 154 and 181 from
  `<vault>/.obsidian.vimrc`. Until then the vimrc and the plugin both map the keys, and the vimrc wins in the engine.
  The normal-mode lines stay.
- Rollback: toggle the feature off in settings, restore the vimrc lines.

## Decisions

| # | Question | Decision | Why |
|---|----------|----------|-----|
| 1 | Keys | The six listed, plus g`; fixed in one table | The user's list; a configurable key set is a larger feature and not asked for |
| 2 | Single charwise line | Inline wrap with that key's pair, caret on the opening delimiter | Today's behaviour, so nothing changes for single lines |
| 3 | g` block | Unchanged (fence) | Decided in `docs/fence-selection.md` |
| 4 | g' | Inserts both quotes | The vimrc line omits the closing quote; the plugin should not copy the bug |
| 5 | Settings | One toggle, `visualSurround` | The keys belong together; one toggle is enough and matches the fence feature |
| 6 | Caret for inline wraps | On the opening delimiter | Matches the vimrc (`<i`) |
| 7 | Engine access | Through `registerVisualAction`, one call per key | Only the bridge touches the engine; the fence path already works this way |
| 8 | Multi-line for `g[` | Each line gets its own `[[ ]]`, selected part only, blank lines skipped | User answer (open question 2) and its follow-up (partial lines: selected part only) |
| 9 | Multi-line for `( " ' { <` | One pair around the whole region | User answer (open question 1) |

## Open questions

None.

## Implementation notes

- The fence feature is generalised, not kept beside the new one: `FenceSelectionPlanner` became `SurroundPlanner`
  driven by the `SURROUNDS` table, `FenceSelectionFeature` became `VisualSurroundFeature`, and the setting became
  `visualSurround`. The old `fenceSelection` key in saved settings is ignored; the default (on) applies.
- Planner decision order: a single charwise line uses the inline pair; otherwise the key's `multiline` mode decides
  (`block` fence, `lines` per-line wrap, `region` one pair around the region). No key is special-cased in the logic.
- Inline wrap puts the opening delimiter first in the change list. With an empty region both inserts share a
  position, and the order decides the result (`()`, not `)(`); a test covers it.
- The vimrc `g'` mapping is wrong (it never inserts the closing quote); the table's `g'` inserts both.
- Engine key notation: the `g<` and `g[` keys work as written in the engine (tests pass through `handleKey`).
- Tests: 147 pass. jsdom cannot run vertical visual motions, so the multi-line cases use `v w e` as before.
- Not verified in Obsidian: each key in the vault, and that the vimrc visual lines are removed after checking.

