import type { EditorView } from "@codemirror/view";

export interface VimPosition {
  line: number;
  ch: number;
}

export interface VimRegister {
  toString(): string;
}

export interface VimApi {
  getRegisterController(): { getRegister(name: string): VimRegister | undefined };
}

export interface VimInputState {
  keyBuffer: string[];
}

export interface VimState {
  insertMode: boolean;
  inputState?: VimInputState;
}

/** The CM5-style adapter Obsidian attaches to every vim-enabled editor as `EditorView.cm`. */
export interface VimAdapter {
  on(event: string, handler: (...args: never[]) => void): void;
  off(event: string, handler: (...args: never[]) => void): void;
  getCursor(which?: string): VimPosition;
  indexFromPos(pos: VimPosition): number;
  state: { vim?: VimState };
}

export type VimEditorView = EditorView & { cm?: VimAdapter };

declare global {
  interface Window {
    CodeMirrorAdapter?: { Vim?: VimApi };
  }
}
