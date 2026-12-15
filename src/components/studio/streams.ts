// Locate literal/hex strings and TJ arrays, respecting PDF escapes, nesting and
// comments. Ambiguous streams, inline images and shorthand operators use the
// fixed-layout export instead of guessing at byte offsets.
export function textRanges(input: string) {
  const out: [number,number][] = [];
  const stack: number[] = [];
  let i = 0, last = -1;
  while (i < input.length) {
    const start = i, ch = input[i++];
    if (/\s|\0/.test(ch)) continue;
    if (ch === '%') { while (i < input.length && !/[\r\n]/.test(input[i])) i++; continue; }
    if (ch === '(') {
      let level = 1;
      while (i < input.length && level) {
        const c = input[i++];
        if (c === '\\') i++;
        else if (c === '(') level++;
        else if (c === ')') level--;
      }
      if (level) throw Error('STRING');
      last = start; continue;
    }
    if (ch === '<' && input[i] !== '<') {
      i = input.indexOf('>', i) + 1;
      if (!i) throw Error('HEX');
      last = start; continue;
    }
    if (ch === '<' && input[i] === '<') { i++; last = -1; continue; }
    if (ch === '[') { stack.push(start); continue; }
    if (ch === ']') { last = stack.pop() ?? -1; continue; }
    while (i < input.length && !/[\s\0()<>\[\]{}%/]/.test(input[i])) i++;
    const op = input.slice(start, i);
    if (op === 'BI' || op === "'" || op === '"') throw Error('UNSUPPORTED_STREAM');
    if (op === 'TJ' || op === 'Tj') {
      if (last < 0 || stack.length) throw Error('OPERAND');
      out.push([last, i]);
    }
    last = -1;
  }
  return out;
}
export const compact = (s: string) => s.normalize('NFKC').replace(/\s/g, '');
