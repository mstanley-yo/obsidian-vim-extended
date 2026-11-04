// [register] [count] [operator] [count] then f/F/t/T plus a target (a char or a <Name> key), or ; / ,
const CHAR_SEARCH = /^(?:"\S)?\d*(?:[dcy<>=!]|g[~uU?@qw])?\d*(?:[fFtT](?:<[A-Za-z-]+>|\S)|[;,])$/;
const CANCELLED = /<Esc>$/;

export class CharSearchCommand {
  /** True when the completed key sequence ran a character search (fFtT with target, or ; ,). */
  isCharSearch(keys: readonly string[]): boolean {
    const joined = keys.join("");
    return !CANCELLED.test(joined) && CHAR_SEARCH.test(joined);
  }
}
