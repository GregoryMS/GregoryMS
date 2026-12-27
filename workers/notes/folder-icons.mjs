// Keep folder preferences separate from tags, including identical names.
export function folderStyle(path,registry,storage,changes) {
  const key='notes-folder-style:'+path;
  let value;
  try { value=JSON.parse(storage.getItem(key)); } catch { /* Ignore malformed preferences. */ }
  const merged={...value,...changes};
  const icon=typeof merged.icon==='string' && Object.hasOwn(registry,merged.icon) ? merged.icon : null;
  const colour=typeof merged.colour==='string' && /^#[a-f0-9]{6}$/i.test(merged.colour) ? merged.colour : null;
  if (changes) {
    if (icon || colour) storage.setItem(key,JSON.stringify({icon,colour}));
    else storage.removeItem(key);
  }
  return {icon,colour};
}

function folderAppearance(path) {
  try { return folderStyle(path,Co,window.localStorage); }
  catch { return {icon:null,colour:null}; }
}

function NotesFolderRow({path,active,open,customise}) {
  const {icon,colour}=Ce.useMemo(()=>folderAppearance(path),[path,customise.revision]);
  return M.jsxs('div',{className:'nav-item folder-row '+(active?'active':''),
    onContextMenu:event=>{event.preventDefault();customise.show();},
    children:[
      M.jsx('button',{type:'button',className:'folder-customise','aria-label':'Change icon and colour for '+path,
        title:'Change folder icon and colour',onClick:customise.show,
        style:colour?{'--folder-tint':colour}:undefined,
        dangerouslySetInnerHTML:{__html:Z4(icon||'folder')}}),
      M.jsx('button',{type:'button',className:'folder-name',onClick:open,
        'aria-current':active?'page':undefined,children:path})
    ]});
}

function NotesFolderColours({appearance,save}) {
  const colours=[['Red','#e45151'],['Orange','#e88232'],['Gold','#dba51a'],['Green','#36a467'],
    ['Teal','#159b9b'],['Blue','#4087e5'],['Purple','#9262de'],['Pink','#db5994']];
  const chosen=appearance.colour;
  return M.jsxs('div',{className:'folder-colours',children:[
    M.jsxs('div',{className:'folder-colour-heading',children:[
      M.jsx('span',{dangerouslySetInnerHTML:{__html:Z4(appearance.icon||'folder')},style:{color:chosen||'var(--accent)'}}),
      M.jsx('strong',{children:'Folder colour'}),
      M.jsx('button',{type:'button',onClick:()=>save({colour:null}),children:'Default colour'})
    ]}),
    M.jsxs('div',{className:'folder-swatches',role:'group','aria-label':'Folder colour',children:[
      ...colours.map(([name,colour])=>M.jsx('button',{type:'button',title:name,'aria-label':name,
        style:{'--swatch':colour},'aria-pressed':chosen===colour,onClick:()=>save({colour})},name)),
      M.jsx('input',{type:'color','aria-label':'Custom folder colour',title:'Custom colour',
        value:chosen||'#4087e5',onChange:event=>save({colour:event.currentTarget.value})})
    ]})
  ]});
}

export function patchFolderIcons(source) {
  const edits=[
    ['Ia.map(Z=>M.jsxs("button",{className:"nav-item "+(E==="folder:"+Z?"active":""),onClick:()=>{R("folder:"+Z),ut(!1),Ue(!1)},children:[M.jsx(ep,{size:17}),M.jsx("span",{children:Z})]},Z))',
     'Ia.map(Z=>M.jsx(NotesFolderRow,{path:Z,active:E==="folder:"+Z,open:()=>{R("folder:"+Z),ut(!1),Ue(!1)},customise:{revision:o,show:()=>u({folder:Z})}},Z))'],
    ['(t.key===wp||t.key===null)&&n()', '(t.key===wp||t.key===null||t.key.startsWith("notes-folder-style:"))&&n()'],
    ['M.jsx(hq,{name:l,onClose:()=>u(null)})','M.jsx(hq,{name:l.folder??l,folder:typeof l==="object",onClose:()=>u(null)})'],
    ['function hq({name:n,onClose:e}){','function hq({name:n,onClose:e,folder=false}){'],
    ['l=MS(n);const[tagIconQuery',`[appearance,setAppearance]=Ce.useState(()=>folder?folderAppearance(n):null),l=folder?appearance.icon:MS(n);
      function saveFolder(changes){
        try{
          setAppearance(folderStyle(n,Co,window.localStorage,changes));
          window.dispatchEvent(new Event(X4));
          i("");
        }catch{i("Could not save folder settings on this device.")}
      }
      const[tagIconQuery`],
    ['try{DP(n,o),e()}','try{if(folder)return saveFolder({icon:o});DP(n,o),e()}'],
    ['children:"TAG ICON"','children:folder?"FOLDER ICON":"TAG ICON"'],
    ['M.jsx("input",{type:"search",className:"tag-icon-search","aria-label":"Search tag icons"',
     'folder&&M.jsx(NotesFolderColours,{appearance,save:saveFolder}),M.jsx("input",{type:"search",className:"tag-icon-search","aria-label":folder?"Search folder icons":"Search tag icons"'],
    ['__html:Z4(_S(n))','__html:Z4(folder?"folder":_S(n))'],
    ['M.jsx("span",{children:"Automatic"}),l===null','M.jsx("span",{children:folder?"Default folder icon":"Automatic"}),l===null'],
    ['"aria-label":"Choose tag icon"','"aria-label":folder?"Choose folder icon":"Choose tag icon"'],
    ['children:"Applies to this tag across your notes on this device."','children:folder?"Changes save automatically on this device.":"Applies to this tag across your notes on this device."']
  ];
  for (const [marker,replacement] of edits) {
    if (!source.includes(marker)) throw new Error('Folder icon integration changed: '+marker);
    source=source.replace(marker,()=>replacement);
  }
  return [folderStyle,folderAppearance,NotesFolderRow,NotesFolderColours].map(fn=>fn.toString()).join('\n')+'\n'+source;
}

export const folderIconStyles=`
.sidebar .section-head .icon-button[aria-label="Create folder"]:is(:hover,:focus-visible,:active) {
  background:var(--sidebar-selected);
  color:var(--sidebar-selected-ink);
}
.sidebar .section-head .icon-button[aria-label="Create folder"] svg { color:inherit; }
.sidebar .folder-row { gap:4px; padding:2px 12px 2px 0; }
.folder-customise { display:grid; place-items:center; width:38px; min-height:38px; flex:none; border-radius:8px; }
.folder-customise:hover { background:var(--sidebar-line); }
.sidebar .folder-row .folder-customise[style] svg { color:var(--folder-tint); }
.folder-row.active .folder-customise[style] svg { background:var(--sidebar); padding:4px; box-sizing:content-box; border-radius:6px; }
.folder-name { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; text-align:start; padding:10px 0; }
.folder-colour-heading { display:flex; gap:8px; align-items:center; font-size:13px; }
.folder-colour-heading span { display:flex; }
.folder-colour-heading button { margin-left:auto; padding:8px 0; color:var(--accent); font-size:12px; }
.folder-swatches { display:flex; flex-wrap:wrap; gap:4px; margin:4px 0 14px; align-items:center; }
.folder-swatches button,.folder-swatches input { width:34px; height:34px; padding:4px; border-radius:50%; cursor:pointer; }
.folder-swatches button::before { content:""; display:block; width:100%; height:100%; background:var(--swatch); border-radius:50%; }
.folder-swatches button[aria-pressed=true] { box-shadow:inset 0 0 0 2px var(--ink); }
.folder-swatches input { border:1px solid var(--line); background:conic-gradient(red,gold,lime,cyan,blue,magenta,red); padding:7px; }
.folder-swatches input::-webkit-color-swatch-wrapper { padding:0; }
.folder-swatches input::-webkit-color-swatch { border:1px solid var(--bg); border-radius:50%; }
.folder-swatches input::-moz-color-swatch { border:1px solid var(--bg); border-radius:50%; }
`;
