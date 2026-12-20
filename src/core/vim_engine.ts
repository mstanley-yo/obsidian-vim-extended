import type { ExParams, VimAdapter, VimApi, VimMode, VimPosition } from "./vim_types";

/** `repeat` is the count typed before the motion (1 when none). */
export type MotionFn = (cm: VimAdapter, head: VimPosition, repeat: number) => VimPosition;
export type ActionFn = (cm: VimAdapter, repeat: number) => void;

const EX_PREFIX: Record<VimMode, string> = { normal: "n", insert: "i", visual: "v" };

/**
 * The only code that calls Obsidian's Vim API (`window.CodeMirrorAdapter.Vim`). Everything else asks this
 * class, so a missing or renamed engine method is handled in one place.
 */
export class VimEngine {
  private readonly mappedKeys = new Set<string>();
  private warned = false;

  /** `getVim` returns the engine object, or undefined when Vim mode is off. */
  constructor(private readonly getVim: () => VimApi | undefined) {}

  available(): boolean {
    return this.getVim() !== undefined;
  }

  handleEx(cm: VimAdapter, line: string): void {
    this.require("handleEx")?.handleEx?.(cm, line);
  }

  defineEx(name: string, run: (params: ExParams) => void): void {
    this.require("defineEx")?.defineEx?.(name, "", (_cm, params) => run(params));
  }

  /** `onSet` gets the new value and the editor it was set on, when Vim knows one. */
  defineOption(
    name: string,
    defaultValue: string | number,
    type: "string" | "number",
    onSet: (value: string | number, cm?: VimAdapter) => void,
  ): void {
    this.require("defineOption")?.defineOption?.(name, defaultValue, type, [], (value, cm) => onSet(value, cm));
  }

  /** Maps `keys` to a motion named `name`. Motions may be used after an operator (d]] etc.). */
  defineMotion(name: string, fn: MotionFn, keys: string): void {
    const vim = this.require("defineMotion");
    if (!vim?.defineMotion || !vim.mapCommand) return;
    vim.defineMotion(name, (cm, head, args) => fn(cm, head, args?.repeat ?? 1));
    vim.mapCommand(keys, "motion", name, {}, {});
  }

  defineAction(name: string, fn: ActionFn, keys: string): void {
    this.registerAction(name, fn);
    this.require("defineAction")?.mapCommand?.(keys, "action", name, {}, {});
  }

  /** Defines an action without mapping it; `mapAction` maps it per mode. */
  registerAction(name: string, fn: ActionFn): void {
    this.require("defineAction")?.defineAction?.(name, (cm, args) => fn(cm, args?.repeat ?? 1));
  }

  /** Maps `lhs` to an action defined by `registerAction`, in one mode. */
  mapAction(lhs: string, name: string, mode: VimMode): void {
    const context = mode === "normal" ? undefined : mode;
    this.require("mapAction")?.mapCommand?.(lhs, "action", name, {}, context ? { context } : {});
  }

  /**
   * Non-recursive mapping in one mode, through the Ex path `nnoremap lhs rhs` (the same path the vimrc uses).
   * The API object's `noremap` does not create mappings for keys missing from the engine's default map.
   */
  mapNonRecursive(cm: VimAdapter, lhs: string, rhs: string, mode: VimMode): void {
    this.handleEx(cm, `${EX_PREFIX[mode]}noremap ${lhs} ${rhs}`);
  }

  unmap(lhs: string, mode: VimMode): void {
    this.require("unmap")?.unmap?.(lhs, mode);
  }

  /** Remembers a key sequence that a mapping in the vimrc defines, so the chord display can clear on it. */
  recordMapping(lhs: string): void {
    this.mappedKeys.add(lhs);
  }

  isMappedKey(chord: string): boolean {
    return this.mappedKeys.has(chord);
  }

  writeRegister(text: string): void {
    this.getVim()?.getRegisterController().getRegister('"')?.setText?.(text);
  }

  private require(method: string): VimApi | undefined {
    const vim = this.getVim();
    if (!vim && !this.warned) {
      this.warned = true;
      console.warn(`[vim-extended] Vim mode is off; ${method} skipped`);
    }
    return vim;
  }
}
