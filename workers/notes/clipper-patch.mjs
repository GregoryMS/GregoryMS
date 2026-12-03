import {installRevision} from './generated/downloads.mjs';

export function patchWebClipper(source) {
  const nav='M.jsxs("button",{className:"nav-item",onClick:()=>{var Z;(Z=fi.current)==null||Z.click(),Ue(!1)},children:[M.jsx(Ey,{size:18}),M.jsx("span",{children:"Import notes"})]})';
  const hook='Ie.current=An,Ce.useEffect(';
  const installPanel='install:M.jsx(M.Fragment,{children:M.jsxs("div",{className:"install-tip",children:[M.jsx(J1,{size:21}),M.jsxs("p",{children:[M.jsx("strong",{children:"Take Notes with you."}),M.jsx("br",{}),"On iPhone, use Share → Add to Home Screen. On desktop, use your browser’s install option. Open once online to enable offline access."]})]})})';
  if (!source.includes(nav)||!source.includes(hook)||!source.includes('const We=new BP')||!source.includes(installPanel)) throw new Error('Notes clipper integration no longer matches the deployed app.');
  source=source.replace(nav,'M.jsxs("button",{className:"nav-item",onClick:()=>{Ue(!1);window.dispatchEvent(new Event("gregle-open-clipper"))},children:[M.jsxs("svg",{width:18,height:18,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:1.8,strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":true,children:[M.jsx("rect",{x:3,y:3,width:18,height:18,rx:3}),M.jsx("path",{d:"M3 8h18M12 11v7M8.5 14.5h7"})]}),M.jsx("span",{children:"Add Webpage"})]})');
  source=source.replace(hook,`Ce.useEffect(()=>{const imported=async event=>{const note=await We.notes.get(event.detail.id);if(note){F("");R("all");jr(note);ve("edit");}};window.addEventListener("gregle-clip-saved",imported);window.gregleNoteOpenReady=true;window.dispatchEvent(new Event("gregle-note-open-ready"));return()=>{window.gregleNoteOpenReady=false;window.removeEventListener("gregle-clip-saved",imported)}},[]);${hook}`);
  source=source.replace(installPanel,installPanel.replace('install:M.jsx(M.Fragment,{children:', 'install:M.jsxs(M.Fragment,{children:[').slice(0,-2)+',M.jsxs("div",{className:"settings-section",children:[M.jsx("h3",{children:"Web clipper"}),M.jsx("p",{children:"Save webpages to Notes from Safari or your desktop browser."}),M.jsxs("div",{className:"button-row",children:[M.jsx("a",{className:"secondary",href:"/clipper/save-to-gregle-notes.shortcut",download:"Save to Gregle Notes.shortcut",children:"Download iPhone & iPad Shortcut"}),M.jsx("a",{className:"secondary",href:"/clipper/install#extension",children:"Chrome & Edge extension"}),M.jsx("a",{className:"secondary",href:"/clipper/install#shortcut",children:"Shortcut setup instructions"})]})]})]})');
  return 'import {installGregleClipper} from "/clipper/client.js";\n'+source+'\ninstallGregleClipper(We);\n';
}
export function patchClipperPrecache(source) {
  const marker='{url:"assets/index-DhCJPDTI.js",revision:"';
  const navigation='denylist:[/^\\/api\\//]';
  if(!source.includes(marker)||!source.includes(navigation))throw new Error('Notes service worker integration changed.');
  return source.replace(navigation,'denylist:[/^\\/api\\//,/^\\/clipper\\//]').replace(marker,'{url:"clipper/install",revision:"'+installRevision+'"},{url:"clipper/client.js",revision:"webclip-v6-shortcut-download"},'+marker+'webclip-v6-shortcut-download-');
}
