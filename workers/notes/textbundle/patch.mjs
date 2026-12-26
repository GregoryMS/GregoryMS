import {textBundleRevision} from '../generated/textbundle-source.mjs';

export const textBundleClientPath = '/textbundle/client.js';

export function patchTextBundle(source) {
  const runtime = '\ninstallGregleClipper(We);';
  const filesPanel = 'children:[M.jsx(Ey,{size:16}),"Import .md or .zip"]})]})]})]}),install:';
  const noteMenu = 'children:[M.jsx(mp,{size:16}),"Export Markdown"]}),M.jsxs("button",{disabled:!y,onClick:()=>void Ru()';
  const contextMenu = 'children:[M.jsx(mp,{size:16}),"Export Markdown"]}),M.jsx("div",{role:"separator",className:"note-context-separator"})';
  const contextAction = 'Z==="export"?fh(new Blob([Mt.body],{type:"text/markdown"}),Mt.path.split("/").pop()):';
  const edits = [
    [runtime, '\nconst {TextBundleFiles,exportNote,importFiles:importGregleFiles}=createTextBundleControls(Ce,M,{db:We,parser:Ln,dav:xu,download:fh});' + runtime],
    ['accept:".md,.markdown,.zip",onChange:Z=>void zo(Z.target.files)',
      'accept:".md,.markdown,.zip,.textpack,.textbundle",onChange:Z=>void importGregleFiles(Z.currentTarget,zo,()=>jn.current,notes=>{F("");R("all");if(notes.length===1)jr(notes[0]);},Ot,fe)'],
    [filesPanel,
      'children:[M.jsx(Ey,{size:16}),"Import .md or .zip"]})]})]}),M.jsx(TextBundleFiles,{' +
      'flush:()=>jn.current,selectNotes:notes=>{F("");R("all");if(notes.length===1)jr(notes[0]);}})]}),install:'],
    [noteMenu,
      'children:[M.jsx(mp,{size:16}),"Export Markdown"]}),' +
      'M.jsxs("button",{disabled:!y,onClick:()=>{ft(!1);const id=y.id;void jn.current.then(()=>exportNote(id,Ot,fe)).catch(error=>fe(String(error)));},' +
      'children:[M.jsx(mp,{size:16}),"Export TextPack"]}),M.jsxs("button",{disabled:!y,onClick:()=>void Ru()'],
    [contextMenu,
      'children:[M.jsx(mp,{size:16}),"Export Markdown"]}),' +
      'M.jsxs("button",{type:"button",role:"menuitem",onClick:()=>t("export-textpack"),children:[M.jsx(mp,{size:16}),"Export TextPack"]}),' +
      'M.jsx("div",{role:"separator",className:"note-context-separator"})'],
    [contextAction, contextAction + 'Z==="export-textpack"?await exportNote(Mt.id,Ot,fe):']
  ];

  for (const [marker, replacement] of edits) {
    if (!source.includes(marker)) throw new Error('TextBundle integration no longer matches the Notes editor.');
    source = source.replace(marker, () => replacement);
  }
  return 'import {createTextBundleControls} from "' + textBundleClientPath + '";\n' + source;
}

export function patchTextBundlePrecache(source, bundlePath) {
  const marker = '{url:' + JSON.stringify(bundlePath.slice(1)) + ',revision:"';
  if (!source.includes(marker)) throw new Error('TextBundle precache could not find the Notes editor.');
  return source.replace(marker,
    '{url:' + JSON.stringify(textBundleClientPath.slice(1)) + ',revision:"' + textBundleRevision + '"},' +
    marker + textBundleRevision + '-');
}
