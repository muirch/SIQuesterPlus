/**
 * Advisory XML pretty-printer for `unpack --pretty`. Inserts newlines and
 * indentation only between adjacent tags, so text content is never reflowed.
 * The output is a human/diff aid, never parsed back (pack ignores it).
 */

const INDENT = '  ';

export function prettyXml(xml: string): string {
  const tokens = xml.replace(/^\uFEFF/, '').split(/(?<=>)(?=<)/);
  const lines: string[] = [];
  let depth = 0;

  for (const token of tokens) {
    const delta = depthDelta(token);
    const indent = token.startsWith('</') ? depth + delta : depth;
    lines.push(INDENT.repeat(Math.max(indent, 0)) + token);
    depth = Math.max(depth + delta, 0);
  }

  return `${lines.join('\n')}\n`;
}

/** Net element-depth change of one token (tags plus any inline text). */
function depthDelta(token: string): number {
  let delta = 0;

  for (const [tag] of token.matchAll(/<[^>]*>/g)) {
    if (tag.startsWith('<?') || tag.startsWith('<!') || tag.endsWith('/>')) {
      continue;
    }

    delta += tag.startsWith('</') ? -1 : 1;
  }

  return delta;
}
