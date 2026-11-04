import { describe, expect, it } from "vitest";
import { VimNoticeFilter } from "../src/core/vim_notice_filter";
import type { VimAdapter } from "../src/core/vim_types";

const YANK = /^\d+ lines? yanked/;

function fakeAdapter() {
  const shown: string[] = [];
  const adapter = {
    openNotification(template: string | { textContent: string | null }) {
      shown.push(typeof template === "string" ? template : (template.textContent ?? ""));
      return () => {};
    },
  } as unknown as VimAdapter;
  return { adapter, shown };
}

describe("VimNoticeFilter", () => {
  it("drops a notice that matches a registered pattern, whether it is a string or an element", () => {
    const { adapter, shown } = fakeAdapter();
    const filter = new VimNoticeFilter();
    filter.add(YANK);
    filter.wrap(adapter);
    adapter.openNotification!("3 lines yanked");
    adapter.openNotification!({ textContent: '12 lines yanked into "a' } as never);
    expect(shown).toEqual([]);
  });

  it("lets other notices through", () => {
    const { adapter, shown } = fakeAdapter();
    const filter = new VimNoticeFilter();
    filter.add(YANK);
    filter.wrap(adapter);
    adapter.openNotification!("Pattern not found: foo");
    expect(shown).toEqual(["Pattern not found: foo"]);
  });

  it("stops filtering after the pattern is removed and after unwrapping", () => {
    const { adapter, shown } = fakeAdapter();
    const filter = new VimNoticeFilter();
    const unsubscribe = filter.add(YANK);
    const unwrap = filter.wrap(adapter);
    unsubscribe();
    adapter.openNotification!("3 lines yanked");
    expect(shown).toEqual(["3 lines yanked"]);
    unwrap();
    adapter.openNotification!("3 lines yanked");
    expect(shown).toEqual(["3 lines yanked", "3 lines yanked"]);
  });
});
