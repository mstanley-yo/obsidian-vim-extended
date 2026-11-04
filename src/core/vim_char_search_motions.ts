import type { EditorView } from "@codemirror/view";
import type { CharSearchResolver } from "./char_search_request";
import { DocumentPosition } from "./document_position";
import type { CharMotionArgs, VimAdapter, VimApi, VimPosition } from "./vim_types";

const MOTION = "vimExtendedCharSearch";

/** The engine's own argument shapes for f/F/t/T, so operators and visual mode treat them the same. */
const MAPPINGS: Array<[keys: string, args: CharMotionArgs]> = [
  ["f<character>", { forward: true, inclusive: true, till: false }],
  ["F<character>", { forward: false, inclusive: false, till: false }],
  ["t<character>", { forward: true, inclusive: true, till: true }],
  ["T<character>", { forward: false, inclusive: false, till: true }],
  [";", { forward: true, inclusive: true, repeatLast: true }],
  [",", { forward: false, inclusive: false, repeatLast: true }],
];

/**
 * Replaces the engine's line-bound f/F/t/T/;/, with one motion that asks a resolver for the target.
 * The motion keeps the engine's last-search state in step, so ; , and the find highlight still agree.
 */
export class VimCharSearchMotions {
  constructor(
    private readonly viewOf: (cm: VimAdapter) => EditorView | null,
    private readonly resolver: () => CharSearchResolver,
  ) {}

  /** Installs the motion and its mappings. Returns false when the engine lacks the API. */
  install(vim: VimApi): boolean {
    if (!vim.defineMotion || !vim.mapCommand || !vim.getVimGlobalState_) return false;
    vim.defineMotion(MOTION, (cm, head, args) => this.move(cm, head, args, vim));
    for (const [keys, args] of MAPPINGS) vim.mapCommand(keys, "motion", MOTION, args);
    return true;
  }

  private move(cm: VimAdapter, head: VimPosition, args: CharMotionArgs, vim: VimApi): VimPosition {
    const view = this.viewOf(cm);
    const last = vim.getVimGlobalState_!().lastCharacterSearch;
    const repeating = args.repeatLast === true;
    const char = repeating ? last.selectedCharacter : (args.selectedCharacter ?? "");
    if (!view || !char) return head;

    // ; keeps the direction of the search it repeats; , reverses it.
    const forward = repeating ? args.forward === last.forward : args.forward;
    const till = repeating ? last.increment !== 0 : args.till === true;
    args.inclusive = forward;
    const cursor = DocumentPosition.toOffset(view.state.doc, head);
    const target = this.resolver()({ view, cursor, char, forward, till, count: args.repeat ?? 1 });

    if (!repeating) {
      // The engine records a real f/F/t/T search only; -1 for forward till, 1 for backward till.
      last.increment = till ? (forward ? -1 : 1) : 0;
      last.forward = args.forward;
      last.selectedCharacter = char;
    }
    return target === null ? head : DocumentPosition.fromOffset(view.state.doc, target);
  }
}
