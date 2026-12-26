// Keep expensive documents out of the synchronous rich editor on initial open.
export function needsLightEditor(body) {
  if (body.length >= 60000) return true;
  let lines = 0, start = 0, cells = 0, images = 0;
  for (let i = 0; i < body.length; i++) {
    if (i - start >= 12000) return true;
    if (body[i] === '\n') {
      if (++lines >= 800) return true;
      start = i + 1;
    }
    if (body[i] === '|' && ++cells >= 800) return true;
    if ((body.startsWith('![', i) || body.startsWith('<img', i)) && ++images >= 32) return true;
  }
  return false;
}

// Dexie returns fresh objects on each save. Retain just the current version
// of each note, even when typing repeatedly in a very large document.
export function indexNoteTags(notes, cache, parse) {
  const active = new Set();
  for (const {id, body, deleted} of notes) {
    if (deleted) continue;
    active.add(id);
    if (cache.get(id)?.body === body) continue;
    const tags = /#[\p{L}\p{N}_]|&(?:num|#)/u.test(body) ? parse(body) : [];
    cache.set(id, {body, tags});
  }
  for (const id of cache.keys()) if (!active.has(id)) cache.delete(id);
  return new Map(Array.from(cache, ([id, entry]) => [id, entry.tags]));
}

export function patchNotePerformance(source) {
  const edits = [
    ['[se,ve]=Ce.useState(localStorage.getItem("notes-mode")||"edit")',
      '[preferredMode,ve]=Ce.useState(localStorage.getItem("notes-mode")||"edit"),' +
      '[manualMode,setManualMode]=Ce.useState(null),' +
      // Decide on open only. Switching editors while typing would lose the selection.
      'lightNote=Ce.useMemo(()=>!!y&&needsLightEditor(y.body),[p,!!y]),' +
      'autoLight=lightNote&&manualMode!==p,' +
      'se=autoLight&&preferredMode!=="read"?"write":preferredMode'],
    ['const jr=Z=>{br(null)', 'const jr=Z=>{setManualMode(null);br(null)'],
    ['ve(Z),localStorage.setItem("notes-mode",Z)', 'setManualMode(p),ve(Z),localStorage.setItem("notes-mode",Z)'],
    ['const lt=se==="edit"?"edit":"write"', 'const lt=preferredMode==="edit"?"edit":"write"'],
    ['className:"mode-trigger","aria-label"', 'className:"mode-trigger",title:autoLight?"Large note opened without formatting. Choose a mode to render it.":undefined,"aria-label"'],
    ['M.jsx("span",{className:"markdown-label",children:"MARKDOWN"})',
      'M.jsx("span",{className:"markdown-label",children:autoLight?"LARGE NOTE":"MARKDOWN"})'],
    ['GN(),bt.lineWrapping', '...(needsLightEditor(e)?[]:[GN()]),bt.lineWrapping'],
    ['"aria-label":"Note editor",spellcheck:"true"', '"aria-label":"Note editor",spellcheck:needsLightEditor(e)?"false":"true"'],
    ['(se!=="write"||y.deleted)&&M.jsx(pq,', '(se!=="write"||y.deleted)&&(autoLight?M.jsx("article",{className:"prose",style:{whiteSpace:"pre-wrap",overflowWrap:"anywhere"},children:S}):M.jsx(pq,'],
    ['M.jsx(pq,{iconRevision:o,body:S,path:y.path,onTagClick:Z=>{R("tag:"+Z),F(""),ut(!1)}})',
      'M.jsx(pq,{iconRevision:o,body:S,path:y.path,onTagClick:Z=>{R("tag:"+Z),F(""),ut(!1)}}))'],
    ['dangerouslySetInnerHTML:{__html:Ln.render(n)}', 'dangerouslySetInnerHTML:Ce.useMemo(()=>({__html:Ln.render(n)}),[n,r])'],
    ['const Ti=d.filter(', 'const tagCache=Ce.useRef(new Map()),tagIndex=Ce.useMemo(()=>indexNoteTags(d,tagCache.current,ZP),[d]),searchText=j.toLowerCase();const Ti=d.filter('],
    ['Z7(Z.body)', '(tagIndex.get(Z.id)??[])'],
    ['Z=>(Z.body+" "+Z.path).toLowerCase().includes(j.toLowerCase())',
      'Z=>!searchText||(Z.body+" "+Z.path).toLowerCase().includes(searchText)'],
    ['const NP=n=>p5(n).replace', 'const NP=n=>p5(n.slice(0,4096)).replace'],
    ['ko=n=>{var t,r,i;const e=p5(n);','ko=n=>{var t,r,i;const e=p5(n.slice(0,8192));']
  ];
  for (const [before, after] of edits) {
    if (!source.includes(before)) throw new Error('Notes performance patch mismatch: ' + before);
    source = source.replaceAll(before, () => after);
  }
  return needsLightEditor.toString() + '\n' + indexNoteTags.toString() + '\n' + source;
}
