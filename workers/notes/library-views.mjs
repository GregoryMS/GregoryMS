export function isArchived(note) {
  return /^Archive\//i.test(note.path);
}

export function containsChecklist(body) {
  if (!/\[[ xX]\]/.test(body)) return false;
  let fence;
  for (const match of body.matchAll(/[^\r\n]+/g)) {
    const line = match[0].replace(/^\s*(?:>\s*)*/, '');
    const marker = /^(`{3,}|~{3,})/.exec(line)?.[0];
    if (fence) {
      if (marker?.startsWith(fence) && !line.slice(marker.length).trim()) fence = undefined;
    } else if (marker) fence = marker;
    else if (/^(?:[-+*]|\d+[.)])\s+\[[ xX]\](?:\s|$)/.test(line)) return true;
  }
  return false;
}

export function libraryGroups(notes, day) {
  const all = [], archive = [], trash = [], todo = [], today = [], pinned = [];
  const end = new Date(day);
  end.setDate(end.getDate()+1);
  for (const note of notes) {
    if (note.deleted) {
      if (!note.moveTargetId) trash.push(note);
    } else if (isArchived(note)) archive.push(note);
    else {
      all.push(note);
      if (note.pinned) pinned.push(note);
      if (note.updated >= day && note.updated < end) today.push(note);
      if (containsChecklist(note.body)) todo.push(note);
    }
  }
  return {all, archive, trash, todo, today, pinned};
}

function useLibraryDay() {
  const midnight = () => new Date().setHours(0,0,0,0);
  const [day, setDay] = Ce.useState(midnight);
  Ce.useEffect(() => {
    let timer;
    function refresh() {
      clearTimeout(timer);
      setDay(midnight());
      const next = new Date().setHours(24,0,0,0);
      timer = setTimeout(refresh, Math.max(1000, next-Date.now()+50));
    }
    refresh();
    window.addEventListener('focus',refresh);
    document.addEventListener('visibilitychange',refresh);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('focus',refresh);
      document.removeEventListener('visibilitychange',refresh);
    };
  }, []);
  return day;
}

// Use the same upload-before-delete queue as a manual file rename. Reversing
// an unsynced move reuses its source record including the original WebDAV ETag.
export async function moveArchiveNote(db,id,rewrite,expectedPath) {
  return db.transaction('rw',db.notes,async () => {
    const note = await db.notes.get(id);
    if (!note || note.deleted || note.titleMove || note.path !== expectedPath)
      throw new Error('This note changed. Reopen it and try again.');
    const restoring = isArchived(note);
    const path = restoring ? note.path.slice(8) : 'Archive/' + note.path;
    if (!path || /^attachments\//i.test(path) || (restoring && /^archive\//i.test(path)))
      throw new Error('Choose a different folder using Rename first.');
    const key = name => name.normalize('NFC').toLowerCase();
    const target = key(path);
    const matches = (await db.notes.toArray()).filter(item => key(item.path) === target || (item.titleMove && key(item.titleMove.path) === target));
    const prior = matches.find(item => item.deleted && item.moveTargetId === id &&
      item.path === path && !item.titleMove && (!item.account || item.account === note.account));
    if (matches.some(item => item !== prior && (!item.deleted || item.dirty || item.titleMove)))
      throw new Error('“' + path + '” is already in use. Rename the note first.');
    const moved = {...note, path, id:prior?.id ?? crypto.randomUUID(),
      body:rewrite(note,path), rev:(prior?.rev ?? 0)+1, dirty:true, deleted:false,
      moveTargetId:undefined, explicitDelete:undefined, titleMove:undefined,
      etag:prior?.etag, remoteFileId:prior?.remoteFileId, baseBody:prior?.baseBody,
      mergePending:undefined};
    await db.notes.put(moved);
    await db.notes.update(id,{deleted:true,dirty:true,moveTargetId:moved.id,rev:note.rev+1});
    return moved;
  });
}

function ArchiveSymbol({size=18}) {
  return M.jsx('svg',{width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',
    strokeWidth:1.8,strokeLinejoin:'round',strokeLinecap:'round','aria-hidden':true,
    children:M.jsx('path',{d:'M3 4h18v5H3zM5 9v11h14V9m-9 4h4'})});
}
function TodaySymbol({size=18}) {
  return M.jsx('svg',{width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',
    strokeWidth:1.8,strokeLinejoin:'round',strokeLinecap:'round','aria-hidden':true,
    children:M.jsx('path',{d:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 3v4m10-4v4M3 10h18m-13 5h2v2H8Z'})});
}

export function withUntagged(groups,tagIndex) {
  return {...groups,untagged:groups.all.filter(note=>!tagIndex.get(note.id)?.length)};
}

function UntaggedSymbol({size=18}) {
  return M.jsx('svg',{width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',
    strokeWidth:1.8,strokeLinejoin:'round',strokeLinecap:'round','aria-hidden':true,
    children:M.jsx('path',{d:'M3 3l18 18M9 3h2l10 10-3 3M3 7v4l10 10 2-2M7 7h.01'})});
}

function NotesFilterGroup({current,select,groups}) {
  const [expanded,setExpanded]=Ce.useState(()=>{
    try { return localStorage.getItem('notes-filters-expanded') !== '0'; }
    catch { return true; }
  });
  function toggle() {
    setExpanded(!expanded);
    try { localStorage.setItem('notes-filters-expanded',expanded?'0':'1'); }
    catch { /* Keep the control usable without persistent storage. */ }
  }
  function row(id,label,Icon) {
    return M.jsxs('button',{type:'button',className:'nav-item '+(current===id?'active':''),
      'aria-current':current===id?'page':undefined,onClick:()=>select(id),
      children:[M.jsx(Icon,{size:18}),M.jsx('span',{children:label}),
        M.jsx('span',{className:'count',children:groups[id].length})]},id);
  }
  return M.jsxs(M.Fragment,{children:[
    M.jsxs('div',{className:'notes-filter-header',children:[
      M.jsx('button',{type:'button',className:'notes-filter-toggle',onClick:toggle,
        'aria-expanded':expanded,'aria-controls':'notes-filter-list',
        'aria-label':expanded?'Collapse note filters':'Expand note filters',
        children:M.jsx('svg',{width:16,height:16,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',
          strokeWidth:2.5,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true,
          children:M.jsx('path',{d:'m9 6 6 6-6 6'})})}),
      row('all','All Notes',J1)
    ]}),
    M.jsxs('div',{id:'notes-filter-list',role:'group','aria-label':'Note filters',hidden:!expanded,
      children:[row('untagged','Untagged',UntaggedSymbol),row('todo','Todo',gT),row('today','Today',TodaySymbol),row('pinned','Pinned',tp),row('archive','Archive',ArchiveSymbol)]})
  ]});
}

export function showLibraryScrollbar({currentTarget: panel}) {
  if (!panel.hasAttribute('data-scrolling')) panel.setAttribute('data-scrolling','');
  clearTimeout(panel.notesScrollTimer);
  panel.notesScrollTimer = setTimeout(() => {
    panel.removeAttribute('data-scrolling');
    delete panel.notesScrollTimer;
  }, 800);
}

export const libraryViewStyles = `
@media (max-width:800px) {
  .note-swipe-pin {
    position:absolute; inset:0 auto 0 0; width:84px; border-radius:8px 0 0 8px;
    display:flex; flex-direction:column; align-items:center; justify-content:center; gap:8px;
    background:var(--button); color:var(--button-ink); font-size:12px; font-weight:600;
  }
  .note-swipe-pin:is(:hover,:focus-visible) { outline:2px solid currentColor; outline-offset:-5px; }
}
/* Keep native touch scrolling and system high-contrast controls. */
@media (any-hover:hover) and (forced-colors:none) {
  :is(.sidebar nav,.notes-panel .notes-list-scroll) {
    --scroll-thumb:transparent;
  }
  :is(.sidebar nav,.notes-panel .notes-list-scroll)[data-scrolling] {
    --scroll-thumb:color-mix(in srgb,var(--ink) 36%,transparent);
  }
  @supports selector(::-webkit-scrollbar) {
    :is(.sidebar nav,.notes-panel .notes-list-scroll)::-webkit-scrollbar {
      width:10px; height:10px; background:transparent;
    }
    :is(.sidebar nav,.notes-panel .notes-list-scroll)::-webkit-scrollbar-track,
    :is(.sidebar nav,.notes-panel .notes-list-scroll)::-webkit-scrollbar-corner {
      background:transparent;
    }
    :is(.sidebar nav,.notes-panel .notes-list-scroll)::-webkit-scrollbar-thumb {
      background:var(--scroll-thumb); background-clip:padding-box;
      border:3px solid transparent; border-radius:999px; min-height:32px;
    }
    :is(.sidebar nav,.notes-panel .notes-list-scroll)::-webkit-scrollbar-thumb:hover,
  :is(.sidebar nav,.notes-panel .notes-list-scroll)::-webkit-scrollbar-thumb:active {
      background-color:color-mix(in srgb,var(--ink) 55%,transparent); border-width:2px;
    }
  }
  @supports not selector(::-webkit-scrollbar) {
    :is(.sidebar nav,.notes-panel .notes-list-scroll) {
      scrollbar-width:thin; scrollbar-color:var(--scroll-thumb) transparent;
    }
  }
}
.notes-filter-header { display:flex; align-items:center; margin-bottom:3px; border-radius:7px; }
.notes-filter-header:has(.nav-item.active) { background:var(--sidebar-selected); }
.notes-filter-header:has(.nav-item.active) .notes-filter-toggle { color:var(--sidebar-selected-ink); background:transparent; }
/* Align the filters and Bin with the 34px disclosure button plus the note icon inset. */
#notes-filter-list .nav-item,
#notes-filter-list + .nav-item { padding-inline-start:38px; }
.notes-filter-header .nav-item { flex:1; margin:0; padding-left:4px; }
.notes-filter-toggle { display:grid; place-items:center; flex:0 0 34px; min-height:42px; border-radius:8px; color:var(--sidebar-icon); }
.notes-filter-toggle:hover { background:var(--sidebar-line); }
.notes-filter-toggle:focus-visible { outline:2px solid var(--sidebar-ink); outline-offset:-3px; }
.notes-filter-toggle[aria-expanded="true"] svg { transform:rotate(90deg); }
#notes-filter-list[hidden] { display:none; }
@media (prefers-reduced-motion:no-preference) { .notes-filter-toggle svg { transition:transform .15s ease; } }
`;

// The existing swipe row owns touch tracking, cancellation and dismissal. Store
// its signed open offset so there's still only one exposed action in the list.
export function patchNoteSwipes(source) {
  const changes = [
    ['function lq({children:n,open:e,onOpen:t,onDelete:r,enabled:i,label:l})',
     'function lq({children:n,open:e,onOpen:t,onDelete:r,enabled:i,label:l,pinned,onPin})'],
    ['open:Ya===Z.id,onOpen:ge=>Rl(lt=>ge?Z.id:lt===Z.id?null:lt)',
     `open:Ya?.id===Z.id?Ya.offset:0,
      onOpen:offset=>Rl(prev=>offset?{id:Z.id,offset}:prev?.id===Z.id?null:prev),
      pinned:Z.pinned,onPin:()=>{Rl(null);Ux(Z.id).catch(error=>fe(String(error)))}`],
    // Only a new touch on an action can bypass the post-swipe click guard.
    ['ee.target.closest(".note-swipe-delete"))return;',
     'ee.target.closest(".note-swipe-delete,.note-swipe-pin")&&(d.current=0,true))return;'],
    ['start:p.current.open?-84:0', 'start:p.current.open'],
    // Reserve the left edge for the library drawer. A closing drag can only
    // dismiss the current action, never expose the opposite one.
    ['if(!S.start&&te>0){Q();return}S.locked=!0',
     'if(!S.start&&te>0&&S.x<=32){Q();return}S.side=Math.sign(S.start||te);S.locked=!0'],
    ['f(Math.max(-84,Math.min(0,S.start+te)))',
     'f(S.side*Math.max(0,Math.min(84,S.side*(S.start+te))))'],
    ['p.current.onOpen(te===0?se<-32:se<32)',
     'p.current.onOpen((te===0?S.side*se>32:S.side*se>-32)?S.side*84:0)'],
    ['const g=i?o??(e?-84:0):0;', 'const g=i?o??e:0,pinLabel=pinned?"Unpin":"Pin";'],
    ['i&&M.jsxs("button",{type:"button",className:"note-swipe-delete"',
     `i&&(e>0||g>0)?M.jsxs("button",{type:"button",className:"note-swipe-pin",
       "aria-label":pinLabel+" "+l,disabled:e<=0,tabIndex:e>0?0:-1,"aria-hidden":e<=0,
       onClick:onPin,children:[M.jsx(tp,{size:22,fill:pinned?"currentColor":"none"}),M.jsx("span",{children:pinLabel})]
     }):i&&M.jsxs("button",{type:"button",className:"note-swipe-delete"`]
  ];
  for (const [marker,replacement] of changes) {
    if (!source.includes(marker)) throw new Error('Note swipe integration changed: '+marker);
    source=source.replace(marker,()=>replacement);
  }
  return source;
}

export function patchLibraryViews(source) {
  source=patchNoteSwipes(source);
  const changes = [
    ['M.jsxs("nav",{"aria-label":"Library",','M.jsxs("nav",{"aria-label":"Library",onScroll:showLibraryScrollbar,'],
    ['className:"notes-list-scroll",','className:"notes-list-scroll",onScroll:showLibraryScrollbar,'],
    ['const tagCache=Ce.useRef(new Map())',
      'const libraryDay=useLibraryDay(),baseGroups=Ce.useMemo(()=>libraryGroups(d,libraryDay),[d,libraryDay]),tagCache=Ce.useRef(new Map())'],
    ['indexNoteTags(d,tagCache.current,ZP),[d]', 'indexNoteTags(baseGroups.all,tagCache.current,ZP),[baseGroups.all]),groups=Ce.useMemo(()=>withUntagged(baseGroups,tagIndex),[baseGroups,tagIndex]'],
    ['const Ti=d.filter(Z=>E==="trash"?Z.deleted:!Z.deleted)', 'const Ti=(Object.hasOwn(groups,E)?groups[E]:groups.all)'],
    ['Ia=[...new Set(d.filter(Z=>!Z.deleted&&Z.path.includes("/"))','Ia=[...new Set(groups.all.filter(Z=>Z.path.includes("/"))'],
    ['ea=[...new Set(d.filter(Z=>!Z.deleted).flatMap','ea=[...new Set(groups.all.flatMap'],
    ['Fa=d.filter(Z=>!Z.deleted).length,Ga=E==="all"?"All notes"', 'Fa=groups.all.length,Ga=E==="untagged"?"Untagged":E==="archive"?"Archive":E==="today"?"Today":E==="todo"?"Todo":E==="all"?"All Notes"'],
    ['[["all",J1,"All notes",Fa],["pinned",tp,"Pinned",d.filter(Z=>Z.pinned&&!Z.deleted).length],["trash",hh,"Bin",d.filter(Z=>Z.deleted).length]',
      'M.jsx(NotesFilterGroup,{current:E,groups,select:id=>{R(id);Ue(!1);ut(!1)}}),[["trash",hh,"Bin",groups.trash.length]'],
    ['(E==="trash"||E==="pinned"||E.startsWith("tag:"))', '(["archive","todo","trash","pinned"].includes(E)||E.startsWith("tag:"))'],
    ['async function kc(Z){',`async function toggleArchive(note){
      ft(false);
      try {
        if(i.current) await i.current;
        await jn.current;
        if(RS()) throw new Error("Device data cleared.");
        const moved=await moveArchiveNote(We,note.id,rewriteAttachmentLinks,note.path);
        if(Vn.current===note.id) xa();
        Ot(isArchived(moved)?"Note archived":"Note restored from Archive");
        if(ot&&Ct.connected) void An();
      }catch(error){fe(String(error))}
    }async function kc(Z){`],
    ['Z==="pin"?await Ux(ge):Z==="open"', 'Z==="archive"?await toggleArchive(Mt):Z==="pin"?await Ux(ge):Z==="open"'],
    ['M.jsxs("button",{type:"button",role:"menuitem",onClick:()=>t("trash")',
      '!n.deleted&&M.jsxs("button",{type:"button",role:"menuitem",onClick:()=>t("archive"),children:[M.jsx(ArchiveSymbol,{size:16}),isArchived(n)?"Unarchive":"Archive"]}),M.jsxs("button",{type:"button",role:"menuitem",onClick:()=>t("trash")'],
    ['M.jsxs("button",{disabled:!y,onClick:()=>void Ru()',
      'y&&!y.deleted&&M.jsxs("button",{onClick:()=>void toggleArchive(y),children:[M.jsx(ArchiveSymbol,{size:16}),isArchived(y)?"Unarchive":"Archive"]}),M.jsxs("button",{disabled:!y,onClick:()=>void Ru()'],
    ['moveTargetId:void 0,rev:ge.rev+1,updated:Date.now()', 'moveTargetId:void 0,rev:ge.rev+1'],
    ['moveTargetId:void 0,rev:y.rev+1,updated:Date.now()', 'moveTargetId:void 0,rev:y.rev+1'],
    ['moveTargetId:void 0,rev:Rt.rev+1,updated:Date.now()', 'moveTargetId:void 0,rev:Rt.rev+1']
  ];
  for (const [marker, replacement] of changes) {
    if (!source.includes(marker)) throw new Error('Library view integration changed: '+marker);
    source=source.replace(marker,()=>replacement);
  }
  return [isArchived,containsChecklist,libraryGroups,useLibraryDay,moveArchiveNote,ArchiveSymbol,TodaySymbol,withUntagged,UntaggedSymbol,NotesFilterGroup,showLibraryScrollbar]
    .map(fn=>fn.toString()).join('\n')+'\n'+source;
}
