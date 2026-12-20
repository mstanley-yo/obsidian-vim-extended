import { MarkdownView, type App } from "obsidian";
import type { VimAdapter, VimPosition } from "../../core/vim_types";
import type { VimEngine } from "../../core/vim_engine";
import { followLinkUnderCursor } from "./follow_link_under_cursor";
import { FENCED_CODEBLOCK_REGEX, HEADING_REGEX, LINK_REGEX } from "./markdown_patterns";
import { findJumpIndex, isWithinMatch, type JumpDirection } from "./jump_to_pattern";
import { moveSkippingFolds } from "./move_skipping_folds";
import type { EditorLike } from "./editor_like";

interface CommandsHost {
  commands: { executeCommandById(id: string): boolean };
}

/**
 * Vim keys for Obsidian: ]] [[ (headings), gl gL (links), zj zk (move over folds) and gf (follow link).
 * Always on, as in obsidian-vimrc-support, so they are registered once and cannot be unregistered.
 */
export class ObsidianMotions {
  constructor(
    private readonly engine: VimEngine,
    private readonly app: App,
  ) {}

  install(): void {
    this.engine.defineMotion("jumpToNextHeading", (cm, head, repeat) => this.jumpToHeading(cm, head, repeat, "next"), "]]");
    this.engine.defineMotion("jumpToPreviousHeading", (cm, head, repeat) => this.jumpToHeading(cm, head, repeat, "previous"), "[[");
    this.engine.defineMotion("jumpToNextLink", (cm, head, repeat) => this.jumpToLink(cm, head, repeat, "next"), "gl");
    this.engine.defineMotion("jumpToPreviousLink", (cm, head, repeat) => this.jumpToLink(cm, head, repeat, "previous"), "gL");
    this.engine.defineAction("moveDownSkippingFolds", (_cm, repeat) => this.moveFolds(repeat, "down"), "zj");
    this.engine.defineAction("moveUpSkippingFolds", (_cm, repeat) => this.moveFolds(repeat, "up"), "zk");
    this.engine.defineAction("followLinkUnderCursor", () => this.followLink(), "gf");
  }

  private jumpToHeading(cm: VimAdapter, head: VimPosition, repeat: number, direction: JumpDirection): VimPosition {
    const text = cm.getValue();
    const codeblocks = [...text.matchAll(FENCED_CODEBLOCK_REGEX)];
    const idx = findJumpIndex(text, cm.indexFromPos(head), repeat, HEADING_REGEX, direction, (match) =>
      !codeblocks.some((block) => isWithinMatch(block, match.index ?? 0)),
    );
    return idx === null ? head : cm.posFromIndex(idx);
  }

  private jumpToLink(cm: VimAdapter, head: VimPosition, repeat: number, direction: JumpDirection): VimPosition {
    const text = cm.getValue();
    const idx = findJumpIndex(text, cm.indexFromPos(head), repeat, LINK_REGEX, direction);
    return idx === null ? head : cm.posFromIndex(idx);
  }

  private moveFolds(repeat: number, direction: "up" | "down"): void {
    const editor = this.activeEditor();
    if (editor) moveSkippingFolds(editor, repeat, direction);
  }

  private followLink(): void {
    const editor = this.activeEditor();
    if (!editor) return;
    followLinkUnderCursor(editor, () => {
      // app.commands is not in Obsidian's public typings; executeCommandById is what the old plugin's obcommand used.
      (this.app as unknown as CommandsHost).commands.executeCommandById("editor:follow-link");
    });
  }

  private activeEditor(): EditorLike | null {
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    return view ? (view.editor as unknown as EditorLike) : null;
  }
}
