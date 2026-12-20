/**
 * The `vim.opt` object: `vim.opt.tabstop = 2` runs `set tabstop=2`, `vim.opt.clipboard = true` runs `set clipboard`,
 * `false` runs `set noclipboard`. Reads return undefined; the engine has no option getters.
 */
export class VimOptProxy {
  static create(runEx: (line: string) => void): Record<string, unknown> {
    return new Proxy(
      {} as Record<string, unknown>,
      {
        set(_target, name, value) {
          runEx(VimOptProxy.setLine(String(name), value));
          return true;
        },
      },
    );
  }

  static setLine(name: string, value: unknown): string {
    if (value === true) return `set ${name}`;
    if (value === false) return `set no${name}`;
    return `set ${name}=${String(value)}`;
  }
}
