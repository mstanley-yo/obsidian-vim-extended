// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { YankNotice } from "../src/features/yank_highlight/yank_notice";

function notice(text: string): HTMLElement {
  const dialog = document.createElement("div");
  dialog.className = "CodeMirror-dialog CodeMirror-dialog-bottom";
  const message = document.createElement("div");
  message.className = "cm-vim-message";
  message.textContent = text;
  dialog.appendChild(message);
  document.body.appendChild(dialog);
  return dialog;
}

describe("YankNotice", () => {
  it("hides the notice for a multi-line yank, with or without a register", () => {
    const plain = notice("3 lines yanked");
    const named = notice('4 lines yanked into "a');
    new YankNotice().hide();
    expect(plain.style.display).toBe("none");
    expect(named.style.display).toBe("none");
    plain.remove();
    named.remove();
  });

  it("leaves other Vim messages alone", () => {
    const search = notice("Pattern not found: foo");
    new YankNotice().hide();
    expect(search.style.display).toBe("");
    search.remove();
  });
});
