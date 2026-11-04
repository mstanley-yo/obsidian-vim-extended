import type { Text } from "@codemirror/state";
import type { TextRange } from "../../core/text_range";
import { CodeFence } from "./code_fence";
import { InlineWrap } from "./inline_wrap";
import { PerLineWrap } from "./per_line_wrap";
import type { SelectionEdit } from "./selection_edit";
import { SelectionLines } from "./selection_lines";
import type { Surround } from "./surround";
import { SurroundRegion } from "./surround_region";

/**
 * Chooses the edit for a surround key and a selection. A single charwise line always gets the inline pair. A
 * linewise or multi-line selection gets the key's multi-line behaviour. Pure.
 */
export class SurroundPlanner {
  private readonly lines = new SelectionLines();
  private readonly region = new SurroundRegion();
  private readonly inline = new InlineWrap();
  private readonly fence = new CodeFence();
  private readonly perLine = new PerLineWrap();

  plan(doc: Text, ranges: readonly TextRange[], linewise: boolean, surround: Surround): SelectionEdit {
    const region = this.region.of(doc, ranges, linewise);
    const span = this.lines.of(doc, ranges);
    if (!linewise && span.first === span.last) {
      return this.inline.plan(region.from, region.to, surround.open, surround.close);
    }
    switch (surround.multiline) {
      case "block":
        if (!surround.block) throw new Error(`${surround.key}: block mode needs a block pair`);
        return this.fence.plan(doc, span, surround.block);
      case "lines":
        return this.perLine.plan(doc, span, region, surround.open, surround.close);
      case "region":
        return this.inline.plan(region.from, region.to, surround.open, surround.close);
    }
  }
}
