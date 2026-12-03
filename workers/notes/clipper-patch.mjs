export function patchWebClipper(source) {
  const nav='M.jsxs("button",{className:"nav-item",onClick:()=>{var Z;(Z=fi.current)==null||Z.click(),Ue(!1)},children:';
  const hook='Ie.current=An,Ce.useEffect('; 
  if (!source.includes(nav)||!source.includes(hook)||!source.includes('const We=new BP')) throw new Error('Notes clipper integration no longer matches the deployed app.');
  source=source.replace(nav,'M.jsxs("button",{className:"nav-item",onClick:()=>{Ue(!1);window.dispatchEvent(new Event("gregle-open-clipper"))},children:[M.jsx(Ey,{size:18}),M.jsx("span",{children:"Import webpage"})]}),'+nav);
  source=source.replace(hook,`Ce.useEffect(()=>{const imported=async event=>{const note=await We.notes.get(event.detail.id);if(note){F("");R("all");jr(note);ve("edit");}};window.addEventListener("gregle-clip-saved",imported);return()=>window.removeEventListener("gregle-clip-saved",imported)},[]);${hook}`);
  return 'import {installGregleClipper} from "/clipper/client.js";\n'+source+'\ninstallGregleClipper(We);\n';
}
export function patchClipperPrecache(source) {
  const marker='{url:"assets/index-DhCJPDTI.js",revision:"';
  if(!source.includes(marker))throw new Error('Notes service worker integration changed.');
  return source.replace(marker,'{url:"clipper/client.js",revision:"webclip-v1"},'+marker+'webclip-v1-');
}
