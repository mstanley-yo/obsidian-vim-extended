import type { Extension } from "@codemirror/state";
import type { Feature } from "../../core/feature";
import { relativeLineNumberGutter } from "./relative_line_number_gutter";

export class RelativeLineNumbersFeature implements Feature {
  readonly id = "relativeLineNumbers" as const;

  extensions(): Extension[] {
    return [relativeLineNumberGutter()];
  }

  enable(): void {}

  disable(): void {}
}
