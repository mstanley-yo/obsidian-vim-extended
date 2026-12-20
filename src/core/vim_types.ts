import type { EditorView } from "@codemirror/view";

export interface VimPosition {
  line: number;
  ch: number;
}

export interface VimRegister {
  toString(): string;
  setText?(text: string): void;
}

/** The modes a mapping can apply to; the engine's own names. */
export type VimMode = "normal" | "insert" | "visual";

export interface ExParams {
  args?: string[];
  argString: string;
}

/** Arguments the engine passes to a motion; `till` is ours (the engine ignores unknown keys). */
export interface CharMotionArgs {
  forward: boolean;
  inclusive?: boolean;
  /** Count typed before the motion. */
  repeat?: number;
  selectedCharacter?: string;
  /** ; and , (set by our mapping). */
  repeatLast?: boolean;
  /** t/T (set by our mapping). */
  till?: boolean;
}

export interface LastCharacterSearch {
  /** 0 for f/F; -1 for t (forward) and 1 for T (backward), as the engine records it. */
  increment: number;
  forward: boolean;
  selectedCharacter: string;
}

export interface VimApi {
  getRegisterController(): { getRegister(name: string): VimRegister | undefined };
  /** Underscore API, but it is the only place Vim keeps the last f/F/t/T target. */
  getVimGlobalState_?(): { lastCharacterSearch: LastCharacterSearch };
  /** The engine calls motions with its own state as the 4th and 5th arguments (operator, visual mode). */
  defineMotion?(
    name: string,
    fn: (cm: VimAdapter, head: VimPosition, args: CharMotionArgs, engine?: EngineState, input?: InputState) => VimPosition,
  ): void;
  mapCommand?(
    keys: string,
    type: "motion" | "action",
    name: string,
    args: object,
    extra?: { context?: "visual" | "insert" },
  ): void;
  defineAction?(name: string, fn: (cm: VimAdapter, args: { repeat?: number }, engine?: EngineState) => void): void;
  /** Leaves visual mode, as Escape does. */
  exitVisualMode?(cm: VimAdapter): void;
  /** Runs one Ex line, e.g. "nnoremap go o<Esc>k" or "set clipboard=unnamed". Throws on a bad line. */
  handleEx?(cm: VimAdapter, input: string): void;
  defineEx?(name: string, prefix: string, fn: (cm: VimAdapter, params: ExParams) => void): void;
  defineOption?(
    name: string,
    defaultValue: string | number,
    type: "string" | "number",
    aliases: string[],
    callback?: (value: string | number, cm?: VimAdapter) => void,
  ): void;
  map?(lhs: string, rhs: string, ctx: VimMode): void;
  unmap?(lhs: string, ctx: VimMode): void;
}

export interface EngineState {
  visualMode?: boolean;
  /** V (whole lines) rather than v (characters). */
  visualLine?: boolean;
}

export interface InputState {
  /** Operator waiting for this motion (d, c, y, ...), if any. */
  operator?: string;
}

export interface VimState {
  insertMode: boolean;
}

/** The CM5-style adapter Obsidian attaches to every vim-enabled editor as `EditorView.cm`. */
export interface VimAdapter {
  on(event: string, handler: (...args: never[]) => void): void;
  off(event: string, handler: (...args: never[]) => void): void;
  getValue(): string;
  setOption(name: string, value: unknown): void;
  getCursor(which?: string): VimPosition;
  indexFromPos(pos: VimPosition): number;
  posFromIndex(offset: number): VimPosition;
  /** Shows a notice at the bottom of the editor; returns the function that closes it. */
  openNotification?(template: HTMLElement | string, options?: unknown): () => void;
  state: { vim?: VimState };
}

export type VimEditorView = EditorView & { cm?: VimAdapter };

declare global {
  interface Window {
    CodeMirrorAdapter?: { Vim?: VimApi };
  }
}
