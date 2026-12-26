export function mapMarkdownDestinations(body, parser, relocate, allowAssetSpaces = false) {
  function rewriteText(text) {
    // Consume code spans, escapes and image tags as units so their contents
    // cannot be mistaken for independent Markdown destinations.
    const marker = /\\[^\r\n]|`+|<img\b(?:[^"'<>]|"[^"]*"|'[^']*')*>|\]\([ \t]*|^[ \t]{0,3}\[[^\]\n]+\]:[ \t]*/gim;
    const edits = [];
    for (let match; (match = marker.exec(text));) {
      const token = match[0];
      if (token[0] === '\\') continue;
      if (token[0] === '`') {
        const close = /`+/g;
        close.lastIndex = marker.lastIndex;
        for (let run; (run = close.exec(text));) {
          if (run[0].length !== token.length) continue;
          marker.lastIndex = close.lastIndex;
          break;
        }
        continue;
      }
      if (token[0] === '<') {
        const tag = token.replace(/([\w:.-]+)(\s*=\s*)(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g,
          (attr, name, equals, double, single, bare) => {
            if (name.toLowerCase() !== 'src') return attr;
            const quote = double !== undefined ? '"' : single !== undefined ? "'" : '';
            return name + equals + quote + relocate(double ?? single ?? bare) + quote;
          });
        if (tag !== token) edits.push([match.index, marker.lastIndex, tag]);
        continue;
      }
      const start = marker.lastIndex;
      const dest = parser.helpers.parseLinkDestination(text, start, text.length);
      if (!dest.ok) continue;
      const bracket = text[start] === '<' ? 1 : 0;
      let raw = text.slice(start + bracket, dest.pos - bracket);
      // Some exporters leave spaces unescaped in inline asset filenames.
      // Keep quoted titles separate and stop at the matching parenthesis.
      if (allowAssetSpaces && !bracket && token.startsWith('](') &&
          /^(?:\.\/)?assets\//.test(raw) && text[dest.pos] === ' ') {
        let depth = 0;
        for (let i = start; i < text.length && !/[\r\n]/.test(text[i]); i++) {
          if (text[i] === '\\') { i++; continue; }
          if (text[i] === '(') depth++;
          if (text[i] !== ')' || depth-- > 0) continue;
          const full = text.slice(start, i).replace(/\s+(?:"[^"]*"|'[^']*')$/, '').trimEnd();
          if (full.length > raw.length && !/\s+\([^()]*\)$/.test(full)) {
            raw = full;
            dest.pos = start + full.length;
          }
          break;
        }
      }
      const replacement = relocate(raw);
      if (raw !== replacement) edits.push([start + bracket, dest.pos - bracket, replacement]);
      marker.lastIndex = dest.pos;
    }
    let end = 0;
    return edits.map(([start, stop, value]) => {
      const chunk = text.slice(end, start) + value;
      end = stop;
      return chunk;
    }).join('') + text.slice(end);
  }
  const lines = body.match(/[^\r\n]*(?:\r\n|\r|\n)|[^\r\n]+$/g) ?? [];
  const tokens = parser.parse(body, {});
  let result = '', line = 0;
  for (const token of tokens) {
    if (!token.map || !['inline', 'fence', 'code_block'].includes(token.type)) continue;
    const [start, end] = token.map;
    if (start < line) continue;
    result += rewriteText(lines.slice(line, start).join(''));
    const part = lines.slice(start, end).join('');
    result += token.type === 'inline' ? rewriteText(part) : part;
    line = end;
  }
  return result + rewriteText(lines.slice(line).join(''));
}
