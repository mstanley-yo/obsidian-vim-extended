/**
 * Decides whether a code point matches the searched character. ASCII letters match in either case;
 * every other code point matches only itself. Pure.
 */
export class CharMatcher {
  forChar(char: string): (candidate: string) => boolean {
    const folded = foldAsciiLetters(char);
    return (candidate) => foldAsciiLetters(candidate) === folded;
  }
}

function foldAsciiLetters(text: string): string {
  return text.replace(/[A-Z]/g, (letter) => letter.toLowerCase());
}
