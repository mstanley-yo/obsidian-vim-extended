/** A Markdown heading (H1 to H6) at the start of a line. Naive: it also matches inside code blocks; filter those out. */
export const HEADING_REGEX = /^#{1,6} /gm;

/** A fenced code block: an opening run of 3+ backticks at a line start, closed by a line with at least as many. */
export const FENCED_CODEBLOCK_REGEX = /(^```+)(.*?^\1|.*)/gms;

/** A wikilink, a Markdown link, or a bare URL. Inside a Markdown link only the whole link is one target. */
export const LINK_REGEX = /\[\[.*?\]\]|\[.*?\]\(.*?\)|\w+:\/\/\S+/g;
