// Both editors use UTF-16 offsets. Only inspect a short window around the hit.
export function spellingRange(text, pos, start = 0) {
  if (pos < 0 || pos > text.length) return;
  const left = Math.max(0, pos - 96);
  const window = text.slice(left, pos + 96);
  const point = pos - left;
  const token = window.slice(0, point).split(/\s/).pop() + window.slice(point).split(/\s/)[0];
  if (/(?:https?:|www\.|@|\]\(|^#\p{L})/iu.test(token)) return;
  for (const match of window.matchAll(/[\p{L}\p{M}]+(?:['’][\p{L}\p{M}]+)*/gu)) {
    const word = match[0], at = match.index, end = at + word.length;
    if (at > point) break;
    if (end < point) continue;
    if (word.length < 2 || word.length > 32 || !/^[a-zA-Z'’]+$/.test(word)) return;
    if (/[\d_`]/.test((window[at-1] || '') + (window[end] || ''))) return;
    const from = start + left + at;
    return {word, from, to: from + word.length};
  }
}

export function richSpellingTarget(editor, position) {
  if (position == null || !editor.isEditable) return;
  const {view} = editor, {doc} = view.state;
  const where = doc.resolve(position), parent = where.parent;
  if (!parent.isTextblock || parent.type.spec.code) return;
  // A single placeholder per atom preserves document positions around inline maths and images.
  const text = parent.textBetween(0, parent.content.size, '', () => '\uFFFC');
  const match = spellingRange(text, where.parentOffset, where.start());
  if (!match) return;
  const {from, to, word} = match;
  const node = doc.nodeAt(from);
  if (!node?.isText || node.marks.some(m => m.type.spec.code || m.type.name === 'link')) return;
  // Never overwrite an inline formatting boundary.
  if (doc.resolve(from).nodeAfter.text.length < word.length) return;
  return {word, replace(value) {
    if (editor.isDestroyed || !editor.isEditable || view.state.doc !== doc) return;
    view.dispatch(view.state.tr.replaceWith(from, to, doc.type.schema.text(value, node.marks)).scrollIntoView());
  }};
}

export function markdownSpellingTarget(view, position) {
  if (position == null || view.state.readOnly) return;
  const {doc} = view.state;
  const line = doc.lineAt(position);
  const match = spellingRange(line.text, position - line.from, line.from);
  if (!match) return;
  const {from, to, word} = match;
  return {word, replace(insert) {
    if (view.state.doc !== doc || view.state.readOnly) return;
    view.dispatch({changes: {from, to, insert}, selection: {anchor: from + insert.length},
      userEvent: 'input.replace', scrollIntoView: true});
  }};
}

// Each mounted editor owns at most one dictionary worker. Discard obsolete replies.
export function spellingLookup() {
  let worker, sequence = 0;
  function stop() {
    sequence++;
    worker?.terminate();
    worker = undefined;
  }
  function lookup(word, receive) {
    try {
      worker ??= new Worker('/spelling-en-gb.js');
      const id = ++sequence;
      worker.onerror = stop;
      worker.onmessage = ({data}) => {
        if (data.id !== id) return;
        worker.onmessage = null;
        receive(data.suggestions);
      };
      worker.postMessage({id, word});
    } catch { stop(); }
  }
  return {lookup, stop};
}
