import spellingClient, {spellingRevision} from './generated/spelling-source.mjs';
import {spellingRange, richSpellingTarget, markdownSpellingTarget, spellingLookup} from './spelling/menu.mjs';
import {patchVault} from './vault/patch.mjs';
import vaultClient from './generated/vault-source.mjs';
import {patchFolderIcons,folderIconStyles} from './folder-icons.mjs';
import {patchLibraryViews,libraryViewStyles} from './library-views.mjs';
import {extendThemes, themePicker, themeStyles} from './themes.mjs';
import {patchNotePerformance} from './performance.mjs';
import textBundleClient from './generated/textbundle-source.mjs';
import {patchTextBundle, patchTextBundlePrecache, textBundleClientPath} from './textbundle/patch.mjs';
import {mapMarkdownDestinations} from './textbundle/markdown.mjs';
import {extensionZip,iosShortcut,installHTML,licenses} from './generated/downloads.mjs';
import clipperClient from './generated/client-source.mjs';
import {patchWebClipper,patchClipperPrecache} from './clipper-patch.mjs';
import {boundedBytes} from './importer/fetcher.mjs';
import { patchNotesTagIcons, patchTagIconPrecache, tagIconStyles } from './tag-icons.mjs';
import {appIconPage, appIconStyles, patchAppIconBundle, patchAppIconPrecache, serveAppIcon} from './app-icons.mjs';

const ORIGIN='https://cloud.gregle.uk';
const COOKIE='__Host-notes-session';
const RENEWAL_COOKIE='__Host-notes-renewal';
const DISCONNECTED_COOKIE='__Host-notes-disconnected';
const AGE=30*24*60*60;
const cookie=(name,value,maxAge)=>`${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
const expiresFrom=time=>time+AGE*1000;
const methods=new Set(['GET','HEAD','PROPFIND','PUT','MKCOL','DELETE','MOVE']);
const json=(data,status=200,extra={})=>Response.json(data,{status,headers:{'Cache-Control':'no-store',...extra}});
export function cleanPath(path,allowEmpty=false){if(allowEmpty&&path==='')return '';const parts=path.split('/');if(parts.some(p=>!p||p==='.'||p==='..'||/[\\\x00-\x1f]/.test(p)))throw new Error('Invalid path');return parts.map(encodeURIComponent).join('/');}
const utf8=new TextEncoder();
const b64=bytes=>btoa(String.fromCharCode(...bytes));
const unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function key(env){return crypto.subtle.importKey('raw',unb64(env.SESSION_KEY),'AES-GCM',false,['encrypt','decrypt']);}
export async function seal(data,env){const iv=crypto.getRandomValues(new Uint8Array(12));const bytes=await crypto.subtle.encrypt({name:'AES-GCM',iv},await key(env),utf8.encode(JSON.stringify(data)));return b64(iv)+'.'+b64(new Uint8Array(bytes));}
export async function unseal(value,env){try{const [iv,data]=value.split('.');const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(iv)},await key(env),unb64(data));const s=JSON.parse(new TextDecoder().decode(bytes));if(!Number.isFinite(s.exp)||s.exp<=Date.now()||!s.username||!s.password||!s.folder)return null;return s;}catch{return null;}}
function readCookie(req,name){
  return req.headers.get('Cookie')?.split(';').map(p=>p.trim())
    .find(p=>p.startsWith(name+'='))?.slice(name.length+1);
}
const startedAt=session=>session.startedAt??(session.exp-AGE*1000);
async function getSession(req,env){
  const disconnectedAt=Number(readCookie(req,DISCONNECTED_COOKIE))||0;
  const candidates=await Promise.all([COOKIE,RENEWAL_COOKIE].map(name=>{
    const token=readCookie(req,name);
    return token?unseal(token,env):null;
  }));
  const [original,renewal]=candidates.map(session=>
    session&&startedAt(session)>disconnectedAt?session:null);
  if(!original) return renewal;
  // An older in-flight renewal cannot replace a freshly connected account.
  return renewal&&startedAt(renewal)===startedAt(original)&&renewal.exp>original.exp
    ?renewal:original;
}
const publicSession=s=>s?{connected:true,origin:ORIGIN,username:s.username,folder:s.folder,account:ORIGIN+'/'+s.username+'/'+s.folder}:{connected:false};
const base=s=>ORIGIN+'/remote.php/dav/files/'+encodeURIComponent(s.username)+'/'+cleanPath(s.folder)+'/';
const auth=s=>'Basic '+b64(utf8.encode(s.username+':'+s.password));
async function upstream(url,method,s,body,extra={},options={}){return fetch(url,{...options,method,headers:{Authorization:auth(s),...extra},body,redirect:'manual',signal:AbortSignal.timeout(25000)});}

function strongETag(headers) {
  for (const name of ['OC-ETag', 'ETag']) {
    const tag = headers.get(name);
    if (tag && /^"[\x21\x23-\x7e\x80-\xff]*"$/.test(tag)) return tag;
  }
  return null;
}

function titleMoveDestination(relative, req, session) {
  const supplied = req.headers.get('X-Notes-Destination');
  if (!supplied || !/^"[\x21\x23-\x7e\x80-\xff]*"$/.test(req.headers.get('If-Match') || '')) {
    throw new Error('A conditional Markdown rename is required.');
  }
  const path = decodeURIComponent(supplied);
  const folder = name => name.slice(0, name.lastIndexOf('/') + 1);
  if (!/\.md$/i.test(relative) || !/\.md$/i.test(path) || path === relative ||
      folder(path) !== folder(relative)) throw new Error('Use a different Markdown name in the same folder.');
  return base(session) + cleanPath(path);
}

// Compare streams without buffering the remote file, which may be larger than the upload.
async function sameContent(submitted, stored) {
  const local = submitted.getReader();
  const remote = stored.getReader();
  try {
    let a = await local.read();
    let b = await remote.read();
    let i = 0;
    let j = 0;
    while (!a.done && !b.done) {
      const count = Math.min(a.value.length - i, b.value.length - j);
      for (let k = 0; k < count; k++) {
        if (a.value[i + k] !== b.value[j + k]) return false;
      }
      i += count;
      j += count;
      if (i === a.value.length) {
        a = await local.read();
        i = 0;
      }
      if (j === b.value.length) {
        b = await remote.read();
        j = 0;
      }
    }
    return a.done && b.done;
  } finally {
    void local.cancel().catch(() => {});
    void remote.cancel().catch(() => {});
    local.releaseLock();
    remote.releaseLock();
  }
}

async function confirmStoredETag(target, session, submitted) {
  try {
    // Pair the ETag with the body from the same uncached GET to avoid accepting a concurrent edit.
    const stored = await upstream(target, 'GET', session, undefined, {
      'Accept-Encoding': 'identity', 'Cache-Control': 'no-cache'
    }, { cache: 'no-store' });
    const tag = strongETag(stored.headers);
    if (stored.status === 200 && tag && stored.body) {
      return await sameContent(submitted, stored.body) ? tag : null;
    }
    void stored.body?.cancel().catch(() => {});
  } catch {
    // The client can retry the original save if the verification read fails.
  } finally {
    void submitted.cancel().catch(() => {});
  }
  return null;
}

async function api(req,env){const url=new URL(req.url);if(req.headers.get('Origin')&&req.headers.get('Origin')!==url.origin)return json({error:'Cross-origin requests are not allowed.'},403);if(req.headers.get('Sec-Fetch-Site')==='cross-site')return json({error:'Cross-site requests are not allowed.'},403);
if(url.pathname==='/api/import'){
  if(req.method!=='POST')return json({error:'Method not allowed'},405);
  if(!req.headers.get('Content-Type')?.startsWith('application/json'))return json({error:'JSON required'},415);
  const session=await getSession(req,env);
  if(!session)return json({error:'Connect Nextcloud in Settings to fetch webpages and images. Links and browser clips can be saved locally.'},401);
  if(!env.IMPORTER)return json({error:'The webpage importer is not configured.'},503);
  let body;try{body=await boundedBytes(req,8192);}catch{return json({error:'Request too large'},413);}
  return env.IMPORTER.fetch('https://import.internal/',{method:'POST',headers:{'Content-Type':'application/json','X-Import-User':session.username},body});
}
if(url.pathname==='/api/session'){
if(req.method==='DELETE'){
  const response=json({connected:false});
  response.headers.append('Set-Cookie',cookie(COOKIE,'',0));
  response.headers.append('Set-Cookie',cookie(RENEWAL_COOKIE,'',0));
  // Keep the disconnect effective if a sync completes after this response.
  response.headers.append('Set-Cookie',cookie(DISCONNECTED_COOKIE,Date.now(),AGE+60));
  return response;
}
if(req.method==='GET')return json(publicSession(await getSession(req,env)));
if(req.method!=='POST')return json({error:'Method not allowed'},405);
if(!req.headers.get('Content-Type')?.startsWith('application/json'))return json({error:'JSON required'},415);
if(Number(req.headers.get('Content-Length'))>8192)return json({error:'Request too large'},413);
const data=await req.text();if(data.length>8192)return json({error:'Request too large'},413);let input;try{input=JSON.parse(data);}catch{return json({error:'Invalid JSON'},400);}
const {username,password,folder}=input;if(typeof username!=='string'||typeof password!=='string'||typeof folder!=='string'||!username||username.length>200||username.includes(':')||!password||password.length>500||folder.length>500)return json({error:'Enter your username, app password and notes folder.'},400);
try{cleanPath(folder);}catch{return json({error:'Choose a relative folder such as Notes or Documents/Notes.'},400);}
if(!env.SESSION_KEY)return json({error:'The server session key is not configured.'},503);
const s = { username, password, folder };
const userRoot = ORIGIN + '/remote.php/dav/files/' + encodeURIComponent(username) + '/';
const userResponse = await upstream(userRoot, 'PROPFIND', s, null, { Depth: '0' });
void userResponse.body?.cancel().catch(() => {});
if (userResponse.status === 423)
  return json({error:'Nextcloud has locked your file storage (423). Try connecting again after the lock clears.'},423);
if (!userResponse.ok) {
  const rejected = userResponse.status === 401;
  return json({error: rejected ? 'Nextcloud did not accept that username or app password.' :
    'Nextcloud is unavailable (' + userResponse.status + ').'}, rejected ? 401 : 502);
}
// Create only the folder requested by this user. Never follow upstream redirects with credentials.
let current = userRoot;
for (const part of folder.split('/')) {
  current += encodeURIComponent(part) + '/';
  let folderResponse = await upstream(current, 'PROPFIND', s, null, { Depth: '0' });
  if (folderResponse.status === 404) {
    void folderResponse.body?.cancel().catch(() => {});
    folderResponse = await upstream(current, 'MKCOL', s);
    if (folderResponse.status === 405) {
      void folderResponse.body?.cancel().catch(() => {});
      folderResponse = await upstream(current, 'PROPFIND', s, null, { Depth: '0' });
    }
  }
  void folderResponse.body?.cancel().catch(() => {});
  if (folderResponse.status === 423)
    return json({error:'Nextcloud has locked the folder “' + part + '” (423). Try connecting again after the lock clears.'},423);
  if (!folderResponse.ok) return json({error:'Could not open the notes folder (' + folderResponse.status + ').'},502);
}
s.startedAt=Date.now();
s.exp=expiresFrom(s.startedAt);
const token=await seal(s,env);
return json(publicSession(s),200,{'Set-Cookie':cookie(COOKIE,token,AGE)});}
if(!url.pathname.startsWith('/api/dav/'))return json({error:'Not found'},404);
const s=await getSession(req,env);if(!s)return json({error:'Connect Nextcloud in Settings.'},401);
if(!methods.has(req.method))return json({error:'Method not allowed'},405);
let relative;try{relative=decodeURIComponent(url.pathname.slice('/api/dav/'.length)).replace(/\/$/,'');cleanPath(relative,true);}catch{return json({error:'Invalid path'},400);}
if(!relative&&!['GET','HEAD','PROPFIND'].includes(req.method))return json({error:'Cannot modify the library root'},403);
if(Number(req.headers.get('Content-Length'))>21*1024*1024)return json({error:'Attachment too large'},413);
const headers={};for(const h of ['If-Match','If-None-Match','Content-Type'])if(req.headers.has(h))headers[h]=req.headers.get(h);
if(req.method==='PROPFIND')headers.Depth=req.headers.get('Depth')==='0'?'0':'1';
if (req.method === 'MOVE') {
  try {
    if (url.pathname.endsWith('/')) throw new Error('A Markdown file is required.');
    headers.Destination = titleMoveDestination(relative, req, s);
    headers.Overwrite = 'F';
  } catch {
    return json({error:'Invalid conditional note rename.'},400);
  }
}
const target=base(s)+cleanPath(relative,true)+(url.pathname.endsWith('/')&&relative?'/':'');
const conditionalPut = req.method === 'PUT' &&
  (headers['If-Match'] || headers['If-None-Match'] === '*');
const submitted = conditionalPut ? req.clone().body : null;
const readsBody = req.method === 'GET' || req.method === 'HEAD';
const uncachedRead = readsBody || req.method === 'PROPFIND';
if (uncachedRead) {
  headers['Accept-Encoding'] = 'identity';
  headers['Cache-Control'] = 'no-cache';
}
const r = await upstream(target, req.method, s, readsBody ? undefined : req.body, headers,
  uncachedRead ? { cache: 'no-store' } : undefined);
let tag = r.ok ? strongETag(r.headers) : null;
if (submitted) {
  if ((r.ok && !tag) || r.status === 412) {
    tag = await confirmStoredETag(target, s, submitted);
    if (tag && r.status === 412) {
      void r.body?.cancel().catch(() => {});
      return new Response(null, {
        status: 204, headers: { 'Cache-Control': 'no-store', ETag: tag, 'X-Notes-ETag': tag }
      });
    }
  } else {
    void submitted.cancel().catch(() => {});
  }
}
if(r.status>=300&&r.status<400)return json({error:'Nextcloud redirected the WebDAV request. Check the configured server URL.'},502);
const out=new Headers({'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});for(const h of ['ETag','OC-FileId','Last-Modified','Content-Type','Content-Length'])if(r.headers.has(h))out.set(h,r.headers.get(h));
if (tag) {
  out.set('ETag', tag);
  // The CDN may weaken or remove the standard ETag when delivering the body.
  out.set('X-Notes-ETag', tag);
}
else if (conditionalPut && r.ok) out.delete('ETag');
// Renew once per sync after Nextcloud accepts the root folder listing.
if(!relative&&req.method==='PROPFIND'&&r.ok&&s.exp>Date.now()){
  const renewed={...s,startedAt:startedAt(s),exp:expiresFrom(Date.now())};
  out.append('Set-Cookie',cookie(RENEWAL_COOKIE,await seal(renewed,env),AGE));
}
// Attachments are returned only to authenticated same-origin fetches, never rendered as top-level active HTML.
if (relative && (isAttachmentPath(relative) || !/\.md$/i.test(relative)) && req.method === 'GET')out.set('Content-Disposition','attachment');
return new Response(r.body,{status:r.status,headers:out});}
const security={'X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','X-Frame-Options':'DENY','Permissions-Policy':'camera=(), microphone=(), geolocation=()','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data: https:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'"};

const notesBundlePath = '/assets/index-DhCJPDTI.js';
const richEditorPath = '/assets/RichEditor-B0XbVvDo.js';
const notesStylesPath = '/assets/index-C6Hoo68F.css';
const formattingPatches = [
  [
    "[g,y]=H.useState(!1),[k,b]",
    "[g,y]=H.useState(!1),[formatSection,setFormatSection]=H.useState(\"Text\"),[k,b]"
  ],
  [
    "className:\"rich-heading-trigger\",\"aria-label\":\"Heading style\"",
    "className:\"rich-tool rich-heading-trigger\",\"aria-label\":\"Heading style\""
  ],
  [
    "children:[M.jsx(\"span\",{children:l?`H${l}`:\"T\"}),M.jsx(Xi,{size:12})]",
    "children:[\n  M.jsxs(\"span\",{className:\"rich-heading-glyph\",\"aria-hidden\":true,children:[l?`H${l}`:\"T\",M.jsx(Xi,{size:10})]}),\n  M.jsx(\"span\",{children:\"Heading\"})\n]"
  ],
  [
    "children:[M.jsx(h,{size:18,strokeWidth:1.8}),M.jsx(\"i\",{className:\"colour-indicator\",style:{background:d||(a?\"currentColor\":\"var(--accent)\")}}),M.jsx(\"span\",{children:c})]",
    "children:[M.jsx(h,{size:18,strokeWidth:1.8}),M.jsx(\"i\",{className:\"colour-indicator\",style:{background:d||(a?\"currentColor\":\"var(--accent)\")}}),M.jsx(\"span\",{children:a?\"Text colour\":\"Highlight\"})]"
  ],
  [
    "function F({icon:A,label:D,action:B,",
    "function F({icon:A,label:D,shortLabel,action:B,"
  ],
  [
    "children:[M.jsx(A,{size:18,strokeWidth:1.8}),M.jsx(\"span\",{children:D})]",
    "children:[M.jsx(A,{size:18,strokeWidth:1.8}),M.jsx(\"span\",{children:shortLabel||D})]"
  ],
  [
    "return M.jsxs(\"div\",{className:\"rich-shell\",ref:p,",
    "const formatTools={\n  heading:M.jsx(fM,{editor:x,container:m,onOpen:()=>E(!1)}),\n  colour:M.jsx(pu,{editor:x,kind:\"text\",container:m,onOpen:()=>E(!1)}),\n  highlight:M.jsx(pu,{editor:x,kind:\"highlight\",container:m,onOpen:()=>E(!1)}),\n  undo:M.jsx(F,{icon:Kp,label:\"Undo\",disabled:!x.can().undo(),action:()=>x.chain().undo().run()}),\n  redo:M.jsx(F,{icon:jp,label:\"Redo\",disabled:!x.can().redo(),action:()=>x.chain().redo().run()}),\n  checklist:M.jsx(F,{icon:Cp,label:\"Checklist\",active:x.isActive(\"taskList\"),action:()=>x.chain().toggleTaskList().run()}),\n  bullets:M.jsx(F,{icon:Mp,label:\"Bullet list\",active:x.isActive(\"bulletList\"),action:()=>x.chain().toggleBulletList().run()}),\n  bold:M.jsx(F,{icon:Tp,label:\"Bold\",active:x.isActive(\"bold\"),action:()=>x.chain().toggleBold().run()}),\n  italic:M.jsx(F,{icon:Ep,label:\"Italic\",active:x.isActive(\"italic\"),action:()=>x.chain().toggleItalic().run()}),\n  underline:M.jsx(F,{icon:Up,label:\"Underline\",active:x.isActive(\"underline\"),action:()=>x.chain().toggleUnderline().run()}),\n  link:M.jsx(F,{icon:Ap,label:\"Link\",active:x.isActive(\"link\"),action:te}),\n  table:M.jsx(F,{icon:qp,label:\"Table\",active:x.isActive(\"table\")||C,action:()=>E(!C)}),\n  photo:M.jsx(F,{icon:Dp,label:\"Add photo\",shortLabel:\"Photo\",action:o}),\n  attach:M.jsx(F,{icon:Rp,label:\"Attach file or image\",shortLabel:\"Attach file\",action:i}),\n  strike:M.jsx(F,{icon:Wp,label:\"Strikethrough\",shortLabel:\"Strike\",active:x.isActive(\"strike\"),action:()=>x.chain().toggleStrike().run()}),\n  numbered:M.jsx(F,{icon:zp,label:\"Numbered list\",active:x.isActive(\"orderedList\"),action:()=>x.chain().toggleOrderedList().run()}),\n  outdent:M.jsx(F,{icon:Pp,label:\"Outdent\",disabled:!x.can().liftListItem(x.isActive(\"taskItem\")?\"taskItem\":\"listItem\"),action:()=>x.chain().liftListItem(x.isActive(\"taskItem\")?\"taskItem\":\"listItem\").run()}),\n  indent:M.jsx(F,{icon:$p,label:\"Indent\",disabled:!x.can().sinkListItem(x.isActive(\"taskItem\")?\"taskItem\":\"listItem\"),action:()=>x.chain().sinkListItem(x.isActive(\"taskItem\")?\"taskItem\":\"listItem\").run()}),\n  quote:M.jsx(F,{icon:Hp,label:\"Quote\",active:x.isActive(\"blockquote\"),action:()=>x.chain().toggleBlockquote().run()}),\n  inlineCode:M.jsx(F,{icon:Np,label:\"Inline code\",active:x.isActive(\"code\"),action:()=>x.chain().toggleCode().run()}),\n  codeBlock:M.jsx(F,{icon:_p,label:\"Code block\",active:x.isActive(\"codeBlock\"),action:()=>x.chain().toggleCodeBlock().run()}),\n  equation:M.jsx(F,{icon:Vp,label:\"Equation\",action:Te}),\n  date:M.jsx(F,{icon:Ip,label:\"Insert date\",shortLabel:\"Date\",action:()=>x.chain().insertContent(new Date().toLocaleDateString(void 0,{year:\"numeric\",month:\"long\",day:\"numeric\"})).run()}),\n  divider:M.jsx(F,{icon:Bp,label:\"Divider\",action:()=>x.chain().setHorizontalRule().run()}),\n  clear:M.jsx(F,{icon:Fp,label:\"Clear formatting\",shortLabel:\"Clear style\",action:()=>x.chain().clearNodes().unsetAllMarks().run()})\n};\nconst formatSections={\n  Text:[\"heading\",\"bold\",\"italic\",\"underline\",\"strike\",\"colour\",\"highlight\",\"clear\"],\n  Lists:[\"checklist\",\"bullets\",\"numbered\",\"indent\",\"outdent\",\"quote\",\"divider\"],\n  Insert:[\"link\",\"table\",\"photo\",\"attach\",\"inlineCode\",\"codeBlock\",\"equation\",\"date\"]\n};\nreturn M.jsxs(\"div\",{className:\"rich-shell\",ref:p,"
  ],
  [
    "g&&M.jsx(\"div\",{className:\"rich-tray-header\",children:M.jsx(\"button\",{type:\"button\",className:\"rich-tray-collapse\",title:\"Minimise formatting\",\"aria-label\":\"Minimise formatting\",onMouseDown:A=>A.preventDefault(),onClick:()=>{y(!1),E(!1)},children:M.jsx(Xi,{size:18})})}),M.jsxs(\"div\",{className:\"rich-toolbar\",role:\"toolbar\",\"aria-label\":\"Text editing tools\",children:[M.jsxs(\"div\",{className:\"rich-tool-group rich-history\",children:[M.jsx(F,{icon:Kp,label:\"Undo\",disabled:!x.can().undo(),action:()=>x.chain().undo().run()}),M.jsx(F,{icon:jp,label:\"Redo\",disabled:!x.can().redo(),action:()=>x.chain().redo().run()})]}),M.jsx(fM,{editor:x,container:m,onOpen:()=>E(!1)}),M.jsx(F,{icon:Cp,label:\"Checklist\",active:x.isActive(\"taskList\"),action:()=>x.chain().toggleTaskList().run()}),M.jsx(F,{icon:Mp,label:\"Bullet list\",active:x.isActive(\"bulletList\"),action:()=>x.chain().toggleBulletList().run()}),M.jsx(F,{icon:Tp,label:\"Bold\",active:x.isActive(\"bold\"),action:()=>x.chain().toggleBold().run()}),M.jsx(F,{icon:Ep,label:\"Italic\",active:x.isActive(\"italic\"),action:()=>x.chain().toggleItalic().run()}),M.jsx(F,{icon:Up,label:\"Underline\",active:x.isActive(\"underline\"),action:()=>x.chain().toggleUnderline().run()}),M.jsx(pu,{editor:x,kind:\"text\",container:m,onOpen:()=>E(!1)}),M.jsx(pu,{editor:x,kind:\"highlight\",container:m,onOpen:()=>E(!1)}),M.jsx(F,{icon:Ap,label:\"Link\",active:x.isActive(\"link\"),action:te}),M.jsx(F,{icon:qp,label:\"Table\",active:x.isActive(\"table\")||C,action:()=>E(!C)}),M.jsx(F,{icon:Dp,label:\"Add photo\",action:o}),M.jsx(F,{icon:Rp,label:\"Attach file or image\",action:i}),!g&&M.jsx(\"button\",{type:\"button\",className:`rich-tool rich-expand ${g?\"is-active\":\"\"}`,title:g?\"Fewer formatting options\":\"More formatting options\",\"aria-label\":g?\"Fewer formatting options\":\"More formatting options\",\"aria-expanded\":g,onMouseDown:A=>A.preventDefault(),onClick:()=>{y(!g),E(!1)},children:M.jsx(Xi,{size:18})}),M.jsxs(\"div\",{className:\"rich-extra-tools\",hidden:!g,children:[M.jsx(F,{icon:Wp,label:\"Strikethrough\",active:x.isActive(\"strike\"),action:()=>x.chain().toggleStrike().run()}),M.jsx(F,{icon:zp,label:\"Numbered list\",active:x.isActive(\"orderedList\"),action:()=>x.chain().toggleOrderedList().run()}),M.jsx(F,{icon:Pp,label:\"Outdent\",disabled:!x.can().liftListItem(x.isActive(\"taskItem\")?\"taskItem\":\"listItem\"),action:()=>x.chain().liftListItem(x.isActive(\"taskItem\")?\"taskItem\":\"listItem\").run()}),M.jsx(F,{icon:$p,label:\"Indent\",disabled:!x.can().sinkListItem(x.isActive(\"taskItem\")?\"taskItem\":\"listItem\"),action:()=>x.chain().sinkListItem(x.isActive(\"taskItem\")?\"taskItem\":\"listItem\").run()}),M.jsx(F,{icon:Hp,label:\"Quote\",active:x.isActive(\"blockquote\"),action:()=>x.chain().toggleBlockquote().run()}),M.jsx(F,{icon:Np,label:\"Inline code\",active:x.isActive(\"code\"),action:()=>x.chain().toggleCode().run()}),M.jsx(F,{icon:_p,label:\"Code block\",active:x.isActive(\"codeBlock\"),action:()=>x.chain().toggleCodeBlock().run()}),M.jsx(F,{icon:Vp,label:\"Equation\",action:Te}),M.jsx(F,{icon:Ip,label:\"Insert date\",action:()=>x.chain().insertContent(new Date().toLocaleDateString(void 0,{year:\"numeric\",month:\"long\",day:\"numeric\"})).run()}),M.jsx(F,{icon:Bp,label:\"Divider\",action:()=>x.chain().setHorizontalRule().run()}),M.jsx(F,{icon:Fp,label:\"Clear formatting\",action:()=>x.chain().clearNodes().unsetAllMarks().run()})]})]})",
    "\ng&&M.jsxs(\"div\",{className:\"rich-tray-header\",children:[\n  M.jsx(\"div\",{className:\"rich-format-tabs\",role:\"group\",\"aria-label\":\"Formatting categories\",\n    children:Object.keys(formatSections).map(section=>M.jsx(\"button\",{\n      type:\"button\",\"aria-pressed\":formatSection===section,\n      onMouseDown:event=>event.preventDefault(),\n      onClick:()=>{setFormatSection(section);E(!1)},children:section\n    },section))}),\n  M.jsxs(\"div\",{className:\"rich-format-history\",children:[\n    formatTools.undo,formatTools.redo,\n    M.jsx(\"button\",{type:\"button\",className:\"rich-tray-collapse\",title:\"Minimise formatting\",\n      \"aria-label\":\"Minimise formatting\",onMouseDown:event=>event.preventDefault(),\n      onClick:()=>{y(!1);E(!1)},children:M.jsx(Xi,{size:18})})\n  ]})\n]}),\nM.jsx(\"div\",{className:\"rich-toolbar\",role:\"group\",\"aria-label\":g?formatSection+\" formatting\":\"Text editing tools\",\n  children:g?formatSections[formatSection].map(name=>M.jsx(H.Fragment,{children:formatTools[name]},name)):[\n    M.jsxs(\"div\",{className:\"rich-tool-group rich-history\",children:[formatTools.undo,formatTools.redo]}),\n    formatTools.heading,formatTools.checklist,formatTools.bullets,formatTools.bold,formatTools.italic,\n    formatTools.underline,formatTools.colour,formatTools.highlight,formatTools.link,formatTools.table,\n    formatTools.photo,formatTools.attach,\n    M.jsx(\"button\",{type:\"button\",className:\"rich-tool rich-expand\",title:\"More formatting options\",\n      \"aria-label\":\"More formatting options\",\"aria-expanded\":false,onMouseDown:event=>event.preventDefault(),\n      onClick:()=>{y(!0);E(!1)},children:M.jsx(Xi,{size:18})})\n  ]\n})"
  ]
];
const formattingStyles = "/* Keep every formatting action on the same tile system, including headings. */\n.rich-toolbar .rich-heading-select{display:contents}\n.rich-toolbar .rich-heading-trigger{\n  min-width:0;width:33px;height:34px;padding:0;gap:4px;\n  flex-direction:row;color:var(--muted);font-size:13px\n}\n.rich-toolbar .rich-heading-trigger>.rich-heading-glyph{\n  display:inline-flex;align-items:center;justify-content:center;gap:2px;\n  min-width:0;font:600 13px/1 var(--notes-ui-font,system-ui);white-space:nowrap\n}\n.rich-heading-trigger[aria-expanded=true]{background:var(--accent-soft);color:var(--accent)}\n.rich-toolbar-wrap.expanded{width:min(480px,calc(100% - 24px))}\n.rich-toolbar-wrap.expanded .rich-tray-header{\n  display:flex;flex-wrap:wrap;justify-content:space-between;gap:4px;\n  padding:7px 8px 3px\n}\n.rich-format-tabs,.rich-format-history{display:flex;align-items:center;gap:2px}\n.rich-format-tabs button{\n  min-height:38px;padding:0 9px;border-radius:9px;color:var(--muted);\n  font-size:12px;font-weight:600;white-space:nowrap\n}\n.rich-format-tabs button[aria-pressed=true]{background:var(--accent-soft);color:var(--accent)}\n.rich-format-history .rich-tool,.rich-format-history .rich-tray-collapse{\n  width:37px;height:38px;border-radius:9px;background:transparent\n}\n.rich-format-history .rich-tool span{display:none}\n.rich-format-history :is(.rich-tool,.rich-tray-collapse):hover{background:var(--subtle)}\n.rich-toolbar-wrap.expanded .rich-toolbar{\n  display:grid;grid-template-columns:repeat(4,minmax(0,1fr));align-items:stretch;\n  gap:5px;padding:5px 8px 8px;\n  max-height:min(320px,max(48px,calc(var(--notes-viewport-height,100dvh) - var(--canvas-top) - 70px)))\n}\n.rich-toolbar-wrap.expanded .rich-toolbar :is(.rich-tool,.rich-heading-trigger){\n  width:100%;min-width:0;min-height:50px;height:auto;padding:5px 2px;\n  flex-direction:column;gap:4px;border-radius:8px;background:var(--subtle)\n}\n.rich-toolbar-wrap.expanded .rich-toolbar .rich-tool:is(.is-active,[aria-expanded=true]){\n  background:var(--accent-soft);color:var(--accent)\n}\n.rich-toolbar-wrap.expanded .rich-toolbar .rich-tool>span:not(.rich-heading-glyph){\n  display:block;min-width:0;max-width:100%;overflow:visible;text-overflow:clip;\n  white-space:normal;text-align:center;line-height:1.12;font-size:11px\n}\n.rich-toolbar-wrap.expanded .rich-heading-trigger>.rich-heading-glyph{height:18px}\n.rich-toolbar-wrap.expanded .colour-indicator{top:24px;bottom:auto}\n.rich-toolbar-wrap :is(.rich-tool,.rich-tray-collapse,.rich-format-tabs button):focus-visible{\n  box-shadow:inset 0 0 0 2px var(--accent)\n}\n@media(max-width:700px){\n  .rich-toolbar-wrap:not(.expanded) .rich-toolbar{grid-template-columns:repeat(6,minmax(0,1fr))}\n  .rich-toolbar .rich-heading-trigger{width:100%;height:36px}\n}\n";
const typographyPath = '/typography.js';
const minimumLineHeight = 0.8;
const updatedAssets = new Set([notesBundlePath, richEditorPath, notesStylesPath, typographyPath, '/themes.js', '/sw.js']);

function updateFormattingEditor(source) {
  if (!formattingPatches.every(([before]) => source.includes(before))) return source;
  return formattingPatches.reduce((result, [before, after]) => result.replace(before, () => after), source);
}

function updateOfflineFormatting(source) {
  return source.replace(/(\{url:"index\.html",revision:")([^"]+)("\})/, '$1$2-nextcloud-frame-v1$3')
    .replace(/(\{url:"typography\.js",revision:")([^"]+)("\})/, '$1$2-tight-lines-v1$3')
    .replace(precacheEntry, '{url:"assets/index-DhCJPDTI.js",revision:"notes-spelling-menu-v2"}')
    .replace('{url:"assets/RichEditor-B0XbVvDo.js",revision:null}', '{url:"assets/RichEditor-B0XbVvDo.js",revision:"notes-spelling-menu-v2"}')
    .replace('{url:"assets/index-C6Hoo68F.css",revision:null}', '{url:"assets/index-C6Hoo68F.css",revision:"notes-edit-menu-v1-tight-lines-v1-filters-v9"}');
}

function appendFormattedInlineContent(state, source) {
  // A nested parse runs markdown-it's delimiter and token cleanup passes.
  // Give it its own tokens so those passes cannot change the parent stream.
  const children = [];
  state.md.inline.parse(source, state.md, state.env, children);
  for (const token of children) {
    token.level += state.level;
    state.tokens.push(token);
    state.tokens_meta.push(null);
  }
}

function patchInlineFormatting(source) {
  const colourParse = 'Ln.inline.parse(t.content,n.md,n.env,n.tokens)';
  const richMarkParse = 'Ln.inline.parse(f,n.md,n.env,n.tokens)';
  if (!source.includes(colourParse) || !source.includes(richMarkParse)) return source;
  return appendFormattedInlineContent.toString() + '\n' + source
    .replace(colourParse, 'appendFormattedInlineContent(n,t.content)')
    .replace(richMarkParse, 'appendFormattedInlineContent(n,f)');
}

const previewSource = 'const NP=n=>p5(n)';
const normalisePreview = '.replace(/&(?:amp;)*(?:nbsp|#0*160|#x0*a0);/gi," ")';
const precacheEntry = '{url:"assets/index-DhCJPDTI.js",revision:null}';
const sidebarSettingsAvatar = ',M.jsx("span",{className:"avatar",children:"G"})';

const dateFormatStyles = `
.rich-date-trigger {
  position: relative;
  -webkit-touch-callout: none;
  user-select: none;
  touch-action: manipulation;
}
.rich-date-trigger > .rich-date-more {
  position: absolute;
  bottom: 4px;
  left: 5px;
  width: 9px;
  height: 9px;
  opacity: .72;
  pointer-events: none;
}
.rich-toolbar-wrap:has(.rich-date-menu) { z-index: 24 }
.rich-date-menu {
  position: absolute;
  right: 0;
  bottom: calc(100% + 8px);
  z-index: 22;
  width: min(286px, 100%);
  max-height: min(390px, var(--rich-date-room, 390px));
  overflow: auto;
  overscroll-behavior: contain;
  padding: 6px;
  border: 1px solid var(--line);
  border-radius: 15px;
  background: var(--float-bg);
  box-shadow: var(--shadow);
  backdrop-filter: blur(20px);
  -webkit-backdrop-filter: blur(20px);
}
.rich-date-group + .rich-date-group { border-top: 1px solid var(--line); margin-top: 4px }
.rich-date-group-label { padding: 6px 10px 3px; font-size: 11px; font-weight: 600; color: var(--muted) }
.rich-date-menu button {
  width: 100%;
  min-height: 42px;
  padding: 7px 10px;
  border-radius: 8px;
  text-align: left;
  font-size: 14px;
  font-variant-numeric: tabular-nums;
}
.rich-date-menu button:is(:hover, :focus-visible) { background: var(--subtle) }
`;

function noteDateFormats(date) {
  const padded = value => String(value).padStart(2, '0');
  const day = padded(date.getDate());
  const month = padded(date.getMonth() + 1);
  const year = String(date.getFullYear()).padStart(4, '0');
  const time = padded(date.getHours()) + ':' + padded(date.getMinutes());
  const long = date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const short = date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  const dayFirst = day + '/' + month + '/' + year;
  const iso = year + '-' + month + '-' + day;
  return [long, short, dayFirst, iso, long + ', ' + time, dayFirst + ' ' + time, iso + 'T' + time];
}

function noteDateFormatChoices() {
  return ['long', 'short', 'day-first', 'iso', 'long-time', 'day-first-time', 'iso-time'];
}

function defaultNoteDateFormat() {
  try {
    return Math.max(0, noteDateFormatChoices().indexOf(localStorage.getItem('notes-default-date-format')));
  } catch {
    return 0;
  }
}

function NotesDateTool({ editor, container, onOpen }) {
  const [openedAt, setOpenedAt] = H.useState(null);
  const trigger = H.useRef(null);
  const menu = H.useRef(null);
  const press = H.useRef(null);
  const suppressClick = H.useRef(false);
  const keyboardOpening = H.useRef(null);
  const menuId = H.useId();

  function cancelPress() {
    if (press.current) clearTimeout(press.current.timer);
    press.current = null;
  }

  function focusMenuEdge(edge) {
    const buttons = menu.current?.querySelectorAll('button');
    if (buttons?.length) buttons[edge === 'last' ? buttons.length - 1 : 0].focus();
  }

  H.useEffect(() => cancelPress, []);
  H.useEffect(() => {
    if (!openedAt || !menu.current) return;
    const panel = menu.current;
    const viewport = window.visualViewport;
    const position = () => {
      const visibleTop = viewport?.offsetTop ?? 0;
      const toolbarTop = container.current?.getBoundingClientRect().top ?? visibleTop;
      panel.style.setProperty('--rich-date-room', Math.max(92, toolbarTop - visibleTop - 16) + 'px');
      panel.style.transform = '';
      const lift = Math.max(0, visibleTop + 8 - panel.getBoundingClientRect().top);
      if (lift) panel.style.transform = 'translateY(' + lift + 'px)';
    };
    const closeOutside = event => {
      if (!panel.contains(event.target) && !trigger.current?.contains(event.target)) setOpenedAt(null);
    };
    position();
    if (keyboardOpening.current) focusMenuEdge(keyboardOpening.current);
    document.addEventListener('pointerdown', closeOutside, true);
    window.addEventListener('resize', position);
    viewport?.addEventListener('resize', position);
    viewport?.addEventListener('scroll', position);
    return () => {
      document.removeEventListener('pointerdown', closeOutside, true);
      window.removeEventListener('resize', position);
      viewport?.removeEventListener('resize', position);
      viewport?.removeEventListener('scroll', position);
    };
  }, [openedAt, container]);

  function openMenu(keyboard = null) {
    keyboardOpening.current = keyboard;
    if (!openedAt) {
      onOpen();
      setOpenedAt(new Date());
    } else if (keyboard) focusMenuEdge(keyboard);
  }

  function closeMenu(restoreFocus) {
    setOpenedAt(null);
    if (restoreFocus) trigger.current?.focus({ preventScroll: true });
  }

  function insert(index) {
    if (!editor.isDestroyed) editor.chain().insertContent(noteDateFormats(new Date())[index]).run();
  }

  function beginPress(event) {
    if (!event.isPrimary || event.button !== 0) return;
    cancelPress();
    suppressClick.current = false;
    if (openedAt) return;
    press.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      timer: setTimeout(() => {
        press.current = null;
        suppressClick.current = true;
        openMenu();
      }, 500)
    };
  }

  function movePress(event) {
    const start = press.current;
    if (start?.id === event.pointerId && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10) {
      suppressClick.current = true;
      cancelPress();
    }
  }

  function interruptPress() {
    if (press.current) suppressClick.current = true;
    cancelPress();
  }

  function onTriggerKey(event) {
    if (event.key === 'Enter' || event.key === ' ') suppressClick.current = false;
    if (!['ArrowDown', 'ArrowUp', 'ContextMenu'].includes(event.key) && !(event.shiftKey && event.key === 'F10')) return;
    event.preventDefault();
    cancelPress();
    openMenu(event.key === 'ArrowUp' ? 'last' : 'first');
  }

  function onMenuKey(event) {
    if (event.key === 'Escape' || event.key === 'Tab') {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
      }
      closeMenu(true);
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const buttons = Array.from(menu.current.querySelectorAll('button'));
    const current = buttons.indexOf(document.activeElement);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 :
      (current + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length;
    event.preventDefault();
    buttons[next]?.focus();
  }

  const examples = openedAt ? noteDateFormats(openedAt) : [];
  const groups = [['Date', 0, 4], ['Date & time', 4, 7]];
  return M.jsxs(H.Fragment, { children: [
    M.jsxs('button', {
      ref: trigger, type: 'button', className: 'rich-tool rich-date-trigger',
      'aria-label': 'Insert date', 'aria-haspopup': 'menu', 'aria-expanded': !!openedAt,
      'aria-controls': openedAt ? menuId : undefined, 'aria-keyshortcuts': 'ArrowDown',
      title: 'Insert date (hold for formats)',
      onMouseDown: event => event.preventDefault(),
      onPointerDown: beginPress, onPointerMove: movePress,
      onPointerUp: cancelPress, onPointerCancel: interruptPress, onPointerLeave: interruptPress,
      onContextMenu: event => {
        event.preventDefault();
        if (event.button !== 2 && suppressClick.current && !openedAt) return;
        cancelPress();
        suppressClick.current = true;
        openMenu();
      },
      onKeyDown: onTriggerKey,
      onClick: () => {
        if (suppressClick.current) {
          suppressClick.current = false;
        } else if (openedAt) closeMenu(false);
        else insert(defaultNoteDateFormat());
      },
      children: [
        M.jsx(Ip, { size: 18, strokeWidth: 1.8 }),
        M.jsx('span', { children: 'Date' }),
        M.jsx(Xi, { size: 9, className: 'rich-date-more', 'aria-hidden': true })
      ]
    }),
    openedAt && container.current && wu.createPortal(M.jsx('div', {
      ref: menu, id: menuId, role: 'menu', 'aria-label': 'Insert date format',
      className: 'rich-date-menu', onKeyDown: onMenuKey,
      children: groups.map(([label, first, last]) => M.jsxs('div', {
        className: 'rich-date-group', role: 'group', 'aria-label': label,
        children: [
          M.jsx('div', { className: 'rich-date-group-label', 'aria-hidden': true, children: label }),
          ...examples.slice(first, last).map((example, index) => M.jsx('button', {
            type: 'button', role: 'menuitem', tabIndex: -1,
            onMouseDown: event => event.preventDefault(),
            onClick: () => { insert(first + index); closeMenu(!!keyboardOpening.current); },
            children: example
          }, first + index))
        ]
      }, label))
    }), container.current)
  ] });
}

function patchDateTool(source) {
  const dateButton = 'date:M.jsx(F,{icon:Ip,label:"Insert date",shortLabel:"Date",action:()=>x.chain().insertContent(new Date().toLocaleDateString(void 0,{year:"numeric",month:"long",day:"numeric"})).run()}),';
  if (!source.includes(dateButton)) return source;
  const component = NotesDateTool.toString();
  return component + '\n' + source.replace(dateButton, 'date:M.jsx(NotesDateTool,{editor:x,container:m,onOpen:()=>E(!1)}),');
}

const taskCompletionStyles = `
.settings-section .task-completion-option {
  display: flex;
  align-items: center;
  gap: 10px;
  width: fit-content;
  max-width: 100%;
  min-height: 44px;
  margin: 0;
  font-size: 14px;
  line-height: 1.4;
  cursor: pointer;
}
.settings-section .task-completion-option input[type="checkbox"] {
  flex: none;
  width: 18px;
  height: 18px;
  margin: 0;
  padding: 0;
  accent-color: var(--accent);
}
.task-completion-stamp { color: var(--muted); text-decoration: line-through; font-variant-numeric: tabular-nums }
.rich-content .task-completion-stamp { margin-inline-start: .5em }
@media (max-width: 580px) {
  .settings-nav { grid-template-columns: repeat(6, minmax(0, 1fr)) }
  .settings-nav button { padding-inline: 2px; text-align: center }
}
@media (max-width: 420px) {
  .settings-nav { grid-template-columns: repeat(3, minmax(0, 1fr)) }
  .settings-nav button { min-height: 48px; gap: 4px; font-size: 11px }
}
`;

function taskCompletionEnabled() {
  try {
    return localStorage.getItem('notes-task-completion') === '1';
  } catch {
    return false;
  }
}

function notesSpellCheckEnabled() {
  try { return localStorage.getItem('notes-spellcheck') !== '0'; }
  catch { return true; }
}

function subscribeNotesSpelling(refresh) {
  function storage(event) {
    if (event.key === 'notes-spellcheck' || event.key === null) refresh();
  }
  window.addEventListener('notes-spellcheck-change', refresh);
  window.addEventListener('storage', storage);
  return () => {
    window.removeEventListener('notes-spellcheck-change', refresh);
    window.removeEventListener('storage', storage);
  };
}

function NotesSpellCheckSetting() {
  const enabled = Ce.useSyncExternalStore(subscribeNotesSpelling, notesSpellCheckEnabled);
  const [error, setError] = Ce.useState('');
  function update(event) {
    try {
      localStorage.setItem('notes-spellcheck', event.currentTarget.checked ? '1' : '0');
      window.dispatchEvent(new Event('notes-spellcheck-change'));
      setError('');
    } catch {
      setError('Could not save the spell check setting on this device.');
    }
  }
  return M.jsxs('div', { className: 'settings-section', children: [
    M.jsx('h3', { children: 'Spelling' }),
    M.jsxs('label', { className: 'task-completion-option', children: [
      M.jsx('input', { type: 'checkbox', checked: enabled, onChange: update }),
      M.jsx('span', { children: 'Spell check' })
    ] }),
    M.jsx('p', { children: 'Right-click a word for offline British English suggestions. Underlines follow your device’s spelling settings. Locked notes and large notes in Write mode are excluded.' }),
    enabled && matchMedia('(pointer: fine)').matches && M.jsx('p', {
      children: 'Hold ' + (/Mac/.test(navigator.platform) ? 'Option' : 'Alt') + ' and right-click for your device’s menu.'
    }),
    error && M.jsx('p', { role: 'alert', children: error })
  ] });
}

function TaskCompletionSetting() {
  const [enabled, setEnabled] = Ce.useState(taskCompletionEnabled);
  const [error, setError] = Ce.useState('');
  function update(event) {
    const checked = event.currentTarget.checked;
    try {
      if (checked) localStorage.setItem('notes-task-completion', '1');
      else localStorage.removeItem('notes-task-completion');
      setEnabled(checked);
      setError('');
    } catch {
      setError('Could not save the checklist setting on this device.');
    }
  }
  return M.jsxs('div', { className: 'settings-section', children: [
    M.jsx('h3', { children: 'Checklists' }),
    M.jsxs('label', { className: 'task-completion-option', children: [
      M.jsx('input', { type: 'checkbox', checked: enabled, onChange: update }),
      M.jsx('span', { children: 'Add date and time to completed tasks' })
    ] }),
    error && M.jsx('p', { role: 'alert', children: error })
  ] });
}

function NotesDateFormatSetting() {
  const [selected, setSelected] = Ce.useState(defaultNoteDateFormat);
  const [error, setError] = Ce.useState('');
  const examples = noteDateFormats(new Date());
  function update(event) {
    const index = Number(event.currentTarget.value);
    try {
      localStorage.setItem('notes-default-date-format', noteDateFormatChoices()[index]);
      setSelected(index);
      setError('');
    } catch {
      setError('Could not save the date format on this device.');
    }
  }
  function group(label, from, to) {
    return M.jsx('optgroup', { label, children: examples.slice(from, to).map((example, index) =>
      M.jsx('option', { value: from + index, children: example }, from + index)) });
  }
  return M.jsxs('div', { className: 'settings-section', children: [
    M.jsx('h3', { children: 'Dates' }),
    M.jsxs('label', { className: 'notes-default-date-setting', children: [
      M.jsx('span', { children: 'Default date format' }),
      M.jsxs('select', { value: selected, onChange: update, children: [
        group('Date', 0, 4), group('Date & time', 4, 7)
      ] })
    ] }),
    error && M.jsx('p', { role: 'alert', children: error })
  ] });
}

function taskCompletionMarkup(value) {
  return ' ~~' + value + '~~<!--gregle:completed-->';
}

function readTaskCompletionMarkup(source) {
  return /^ ?~~(\d{2}\/\d{2}\/\d{4} \d{2}:\d{2})~~<!--gregle:completed-->/.exec(source);
}

function renderTaskCompletionPreview(state, silent) {
  if (state.src[state.pos] !== '~') return false;
  const match = readTaskCompletionMarkup(state.src.slice(state.pos, state.posMax));
  if (!match) return false;
  if (!silent) {
    state.push('s_open', 's', 1).attrSet('class', 'task-completion-stamp');
    state.push('text', '', 0).content = match[1];
    state.push('s_close', 's', -1);
  }
  state.pos += match[0].length;
  return true;
}

function taskCompletionExtension() {
  return le.create({
    name: 'taskCompletionStamp',
    inline: true,
    group: 'inline',
    atom: true,
    selectable: false,
    addAttributes() {
      return { value: { default: '', rendered: false } };
    },
    parseHTML() {
      return [{
        tag: 's[data-task-completion]',
        getAttrs: element => {
          const value = element.getAttribute('data-task-completion');
          return readTaskCompletionMarkup(taskCompletionMarkup(value)) ? { value } : false;
        }
      }];
    },
    renderHTML({ node }) {
      return ['s', { class: 'task-completion-stamp', 'data-task-completion': node.attrs.value }, node.attrs.value];
    },
    renderText({ node }) {
      return ' ' + node.attrs.value;
    },
    parseMarkdown(token, helpers) {
      return helpers.createNode('taskCompletionStamp', { value: token.value });
    },
    renderMarkdown(node) {
      return taskCompletionMarkup(node.attrs.value);
    },
    markdownTokenizer: {
      name: 'taskCompletionStamp',
      level: 'inline',
      start(source) {
        const match = / ?~~\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}~~<!--gregle:completed-->/.exec(source);
        return match?.index ?? -1;
      },
      tokenize(source) {
        const match = readTaskCompletionMarkup(source);
        if (match) return { type: 'taskCompletionStamp', raw: match[0], value: match[1] };
      }
    }
  });
}

function changeTaskCompletion(editor, position, item, checked) {
  if (item.attrs.checked === checked) return;
  const { tr, schema } = editor.state;
  tr.setNodeMarkup(position, undefined, { ...item.attrs, checked });
  const stamps = [];
  item.forEach((block, blockOffset) => {
    if (block.type.name !== 'paragraph') return;
    block.forEach((inline, inlineOffset) => {
      if (inline.type === schema.nodes.taskCompletionStamp)
        stamps.push({ at: position + blockOffset + inlineOffset + 2, size: inline.nodeSize });
    });
  });
  for (const stamp of stamps.reverse()) tr.delete(stamp.at, stamp.at + stamp.size);
  if (checked && taskCompletionEnabled() && item.firstChild?.type.name === 'paragraph') {
    const at = tr.mapping.map(position + item.firstChild.nodeSize, -1);
    tr.insert(at, schema.nodes.taskCompletionStamp.create({
      value: noteDateFormats(new Date())[5]
    }));
  }
  editor.view.dispatch(tr);
}

function patchTaskCompletionMain(source) {
  const settingsTab = '["typography","Typography",wT],["sync","Sync",pp]';
  const settingsPanel = 'panels:{typography:M.jsx(iq,{}),appearance:';
  const preview = 'Ln=new ma({html:!1,linkify:!0,breaks:!1});';
  if (![settingsTab, settingsPanel, preview].every(marker => source.includes(marker))) return source;
  const helpers = [taskCompletionEnabled, TaskCompletionSetting, NotesSpellCheckSetting, NotesDateFormatSetting, readTaskCompletionMarkup, renderTaskCompletionPreview]
    .map(fn => fn.toString()).join('\n');
  return helpers + '\n' + source
    .replace(settingsTab, '["typography","Typography",wT],["editing","Editing",gT],["sync","Sync",pp]')
    .replace(settingsPanel, 'panels:{typography:M.jsx(iq,{}),editing:M.jsxs(Ce.Fragment,{children:[M.jsx(NotesDateFormatSetting,{}),M.jsx(TaskCompletionSetting,{})]}),appearance:')
    .replace(preview, preview + 'Ln.inline.ruler.before("strikethrough","task_completion_stamp",renderTaskCompletionPreview);');
}

function patchTaskCompletionRich(source) {
  const toggle = 'e.editor.view.dispatch(e.editor.state.tr.setNodeMarkup(l,void 0,{...a.attrs,checked:o.checked}))';
  const extensions = 's,xS,CS.configure({nested:!0}),';
  if (![toggle, extensions].every(marker => source.includes(marker))) return source;
  const helpers = [taskCompletionEnabled, taskCompletionMarkup, readTaskCompletionMarkup, taskCompletionExtension, changeTaskCompletion]
    .map(fn => fn.toString()).join('\n');
  return helpers + '\n' + source
    .replace(toggle, 'changeTaskCompletion(e.editor,l,a,o.checked)')
    .replace(extensions, 's,xS,taskCompletionExtension(),CS.configure({nested:!0}),');
}

const pullSyncStyles = `
.notes-pull-sync { display: none }
@media (max-width: 800px) {
  .notes-list-scroll { overscroll-behavior-y: none }
  .notes-pull-sync {
    position: absolute;
    z-index: 5;
    top: var(--notes-pull-offset, 10px);
    left: 50%;
    display: flex;
    align-items: center;
    gap: 8px;
    width: max-content;
    max-width: calc(100% - 24px);
    min-height: 34px;
    padding: 6px 13px;
    transform: translateX(-50%);
    border: 1px solid var(--line);
    border-radius: 18px;
    background: var(--panel);
    box-shadow: 0 2px 10px #16101c22;
    color: var(--muted);
    font-size: 13px;
    line-height: 1.35;
    opacity: 0;
    pointer-events: none;
  }
  .notes-pull-sync[data-state] { opacity: 1 }
  .notes-pull-sync[data-state="ready"],
  .notes-pull-sync[data-state="syncing"] { color: var(--accent) }
  .notes-pull-sync svg { flex: none }
  .notes-pull-sync[data-state="syncing"] svg { animation: notes-pull-spin 1s linear infinite }
  @keyframes notes-pull-spin { to { transform: rotate(360deg) } }
  @media (prefers-reduced-motion: reduce) {
    .notes-pull-sync[data-state="syncing"] svg { animation: none }
  }
}
`;

function mountNotesPullSync(list, indicator, sync) {
  const message = indicator.querySelector('span');
  const threshold = 75;
  let gesture;
  let pending = false;
  let disposed = false;
  let hideTimer;

  function hide() {
    clearTimeout(hideTimer);
    delete indicator.dataset.state;
    indicator.style.removeProperty('--notes-pull-offset');
    message.textContent = '';
  }

  function show(state, text, offset = 10) {
    indicator.dataset.state = state;
    indicator.style.setProperty('--notes-pull-offset', offset + 'px');
    if (message.textContent !== text) message.textContent = text;
  }

  function cancel() {
    if (gesture?.active) hide();
    gesture = undefined;
  }

  function blocked() {
    return list.closest('[inert]') ||
      list.ownerDocument.querySelector('[role="dialog"], .note-context-menu');
  }

  function start(event) {
    cancel();
    if (pending || event.touches.length !== 1 || list.scrollTop > 1 || blocked() ||
        event.target.closest?.('button:not(.note-card),a,input,select,textarea,[contenteditable],[data-note-swipe-open]')) return;
    const touch = event.touches[0];
    gesture = { id: touch.identifier, x: touch.clientX, y: touch.clientY, active: false, ready: false };
  }

  function move(event) {
    if (!gesture) return;
    const touch = event.touches[0];
    if (event.touches.length !== 1 || touch.identifier !== gesture.id || event.defaultPrevented ||
        !event.cancelable || list.scrollTop > 1 || blocked()) {
      cancel();
      return;
    }
    const dy = touch.clientY - gesture.y;
    const dx = Math.abs(touch.clientX - gesture.x);
    if (!gesture.active) {
      if (dy < -8 || (dx >= 10 && dx >= dy)) {
        cancel();
        return;
      }
      if (dy < 12 || dy < dx * 1.25) return;
      clearTimeout(hideTimer);
      gesture.active = true;
    }
    event.preventDefault();
    gesture.ready = dy >= threshold;
    show(gesture.ready ? 'ready' : 'pull', gesture.ready ? 'Release to sync' : 'Pull to sync',
      Math.max(2, Math.min(13, Math.round(dy / 6))));
  }

  async function finish() {
    let result;
    try {
      result = await sync();
    } catch (error) {
      result = error instanceof Error ? error.message : String(error);
    } finally {
      pending = false;
    }
    if (disposed) return;
    if (!result) {
      hide();
      return;
    }
    show('result', result);
    hideTimer = setTimeout(hide, 3500);
  }

  function end(event) {
    const released = gesture;
    gesture = undefined;
    if (!released?.active) return;
    event.preventDefault();
    if (!released.ready || event.touches.length || blocked() ||
        !Array.from(event.changedTouches).some(touch => touch.identifier === released.id)) {
      hide();
      return;
    }
    pending = true;
    show('syncing', 'Syncing…');
    void finish();
  }

  list.addEventListener('touchstart', start, { passive: true });
  list.addEventListener('touchmove', move, { passive: false });
  list.addEventListener('touchend', end, { passive: false });
  list.addEventListener('touchcancel', cancel);
  return () => {
    disposed = true;
    list.removeEventListener('touchstart', start);
    list.removeEventListener('touchmove', move);
    list.removeEventListener('touchend', end);
    list.removeEventListener('touchcancel', cancel);
    hide();
  };
}

function patchPullSync(source) {
  const action = 'async function An(Z=!1){if(i.current||r.current)return;';
  const refs = 'const Ie=Ce.useRef(An);Ie.current=An,';
  const panel = 'children:[M.jsxs("div",{className:"notes-list-scroll",children:';
  const result = 'Mt&&!zt.current&&Q(editableNoteBody(Mt)),He(await N4())}catch(lt){fe(lt instanceof Error?lt.message:String(lt))}finally{kt(!1)}})();i.current=ge;try{await ge}finally{i.current=null}';
  const patches = [
    [action, 'async function An(Z=!1){if(r.current)return;if(i.current)return i.current;'],
    [result, 'Mt&&!zt.current&&Q(editableNoteBody(Mt)),He(await N4());return lt}catch(lt){const message=lt instanceof Error?lt.message:String(lt);fe(message);return message}finally{kt(!1)}})();i.current=ge;try{return await ge}finally{i.current=null}'],
    [refs, 'const Ie=Ce.useRef(An),pullSyncList=Ce.useRef(null),pullSyncIndicator=Ce.useRef(null);Ie.current=An,Ce.useEffect(()=>{if(!di||Ge||V||!pullSyncList.current||!pullSyncIndicator.current)return;return mountNotesPullSync(pullSyncList.current,pullSyncIndicator.current,()=>Ie.current(!0))},[di,Ge,V]),'],
    [panel, 'children:[M.jsxs("div",{ref:pullSyncIndicator,className:"notes-pull-sync",role:"status","aria-atomic":true,children:[M.jsx(o4,{size:15,"aria-hidden":true}),M.jsx("span",{})]}),M.jsxs("div",{ref:pullSyncList,className:"notes-list-scroll",children:']
  ];
  if (!patches.every(([before]) => source.includes(before))) return source;
  const updated = patches.reduce((result, [from, to]) => result.replace(from, () => to), source);
  return mountNotesPullSync.toString() + '\n' + updated;
}

function conflictSuffixes(name) {
  return name.match(/(?: \(conflict \d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z-[a-f0-9]{5,8}\))+$/i)?.[0] || '';
}

function boundedConflictPath(path, suffix) {
  const slash = path.lastIndexOf('/');
  const original = path.slice(slash + 1, -3);
  const previous = conflictSuffixes(original);
  const stem = original.slice(0, original.length - previous.length) || 'Note';
  const ending = suffix + '.md';
  const encoder = new TextEncoder();
  const budget = 255 - encoder.encode(ending).length;
  let name = '';
  let size = 0;
  for (const character of stem) {
    size += encoder.encode(character).length;
    if (size > budget) break;
    name += character;
  }
  return path.slice(0, slash + 1) + name + ending;
}

function newConflictPath(path, id) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  return boundedConflictPath(path, ' (conflict ' + stamp + '-' + id.slice(0, 8) + ')');
}

async function prepareQueuedConflict(note, db, isCleared) {
  if (note.etag || note.deleted) return note;
  const name = note.path.split('/').pop();
  if (!/\.md$/i.test(name) || new TextEncoder().encode(name).length <= 255) return note;
  const suffixes = conflictSuffixes(name.slice(0, -3));
  if (!suffixes) return note;
  const path = boundedConflictPath(note.path, suffixes.slice(suffixes.lastIndexOf(' (')));
  return db.transaction('rw', db.notes, async () => {
    if (isCleared()) return;
    const latest = await db.notes.get(note.id);
    if (!latest?.dirty || latest.etag || latest.deleted || latest.path !== note.path ||
        latest.account !== note.account) return;
    await db.notes.update(note.id, { path });
    return { ...latest, path };
  });
}

function markdownChanges(base, edited) {
  let start = 0;
  while (start < base.length && start < edited.length && base[start] === edited[start]) start++;
  let end = base.length;
  let editedEnd = edited.length;
  while (end > start && editedEnd > start && base[end - 1] === edited[editedEnd - 1]) {
    end--;
    editedEnd--;
  }
  const width = editedEnd - start + 1;
  const height = end - start + 1;
  if (width * height > 1_000_000) return null;
  const matches = new Uint32Array(width * height);
  for (let i = height - 2; i >= 0; i--) {
    for (let j = width - 2; j >= 0; j--) {
      const at = i * width + j;
      matches[at] = base[start + i] === edited[start + j]
        ? 1 + matches[at + width + 1]
        : Math.max(matches[at + width], matches[at + 1]);
    }
  }

  const changes = [];
  let i = start;
  let j = start;
  while (i < end || j < editedEnd) {
    if (i < end && j < editedEnd && base[i] === edited[j]) {
      i++;
      j++;
      continue;
    }
    const change = { start: i, end: i, lines: [] };
    do {
      const at = (i - start) * width + j - start;
      if (j < editedEnd && (i === end || matches[at + 1] > matches[at + width])) {
        change.lines.push(edited[j++]);
      } else {
        change.end = ++i;
      }
    } while ((i < end || j < editedEnd) && !(i < end && j < editedEnd && base[i] === edited[j]));
    changes.push(change);
  }
  return changes;
}

function mergeMarkdown(base, local, remote) {
  if (local === remote || base === remote) return local;
  if (base === local) return remote;
  if (typeof base !== 'string') return null;

  // Treat line endings as part of the line, including a missing final newline.
  const lines = content => content.match(/[^\n]*\n|[^\n]+$/g) ?? [];
  const original = lines(base);
  const left = markdownChanges(original, lines(local));
  const right = markdownChanges(original, lines(remote));
  if (!left || !right) return null;
  const result = [];
  let cursor = 0;
  let i = 0;
  let j = 0;
  while (i < left.length || j < right.length) {
    const a = left[i];
    const b = right[j];
    let change;
    if (a && b && a.start === b.start && a.end === b.end) {
      if (a.lines.join('') !== b.lines.join('')) return null;
      change = a;
      i++;
      j++;
    } else if (!b || (a && (a.start < b.start || (a.start === b.start && a.end === a.start)))) {
      change = a;
      i++;
    } else {
      change = b;
      j++;
    }
    if (change.start < cursor) return null;
    result.push(original.slice(cursor, change.start).join(''), change.lines.join(''));
    cursor = change.end;
  }
  result.push(original.slice(cursor).join(''));
  return result.join('');
}

function isAttachmentPath(path) {
  return path.startsWith('attachments/');
}

function isSyncedNotePath(path) {
  return /\.md$/i.test(path) && !/^attachments\/[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}-[^/]+$/i.test(path);
}

function noteAttachmentPath(notePath, link) {
  if (!link || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(link)) return null;
  try {
    const root = 'https://notes.invalid/';
    const url = new URL(link, root + encodedTitleMovePath(notePath));
    const path = decodeURIComponent(url.pathname.slice(1));
    return url.origin + '/' === root && isAttachmentPath(path) ? ip(path) : null;
  } catch {
    return null;
  }
}

function attachmentReferences(note, parser) {
  const paths = new Set();
  if (!note.body.includes('[') && !note.body.includes('<')) return paths;
  for (const token of parser.parse(note.body, {})) {
    for (const child of token.children ?? []) {
      const attr = child.type === 'image' ? 'src' : child.type === 'link_open' ? 'href' : null;
      const path = attr && noteAttachmentPath(note.path, child.attrGet(attr));
      if (path) paths.add(path);
    }
  }
  return paths;
}

function rewriteAttachmentLinks(note, path, from, to) {
  if (!note.body) return note.body;
  function relocate(raw) {
    const link = Ln.utils.unescapeAll(raw);
    const attachment = noteAttachmentPath(note.path, link);
    if (!attachment || (from && attachment !== from)) return raw;
    if (!from && (link.startsWith('/') || titlePathParts(path).folder === titlePathParts(note.path).folder)) return raw;
    return '../'.repeat(path.split('/').length - 1) +
      encodedTitleMovePath(to ?? attachment).replace(/\(/g, '%28').replace(/\)/g, '%29') +
      (raw.match(/[?#].*$/)?.[0] ?? '');
  }
  return mapMarkdownDestinations(note.body, Ln, relocate);
}

function davMetadataRequest() {
  return '<d:propfind xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns" xmlns:nc="http://nextcloud.org/ns"><d:prop>' +
    '<d:getetag/><d:getlastmodified/><d:resourcetype/><d:getcontentlength/><oc:id/><oc:fileid/>' +
    '<nc:lock/><nc:lock-owner-type/><nc:lock-owner-editor/><nc:lock-owner-displayname/></d:prop></d:propfind>';
}

class NextcloudSyncLock extends Error {
  constructor(resource, status = 423) {
    super('Nextcloud returned ' + status + '.');
    this.status = status;
    this.resource = resource;
  }
}

function nextcloudSyncLocks(request, root) {
  const resources = new Map();
  function isLocked(path) {
    if (resources.has(path) || resources.has('')) return true;
    const parts = path.split('/');
    let parent = '';
    for (const part of parts) {
      parent += part + '/';
      if (resources.has(parent) || resources.has(parent.slice(0, -1))) return true;
    }
    return false;
  }
  async function dav(path, method = 'GET', body, headers) {
    const resource = method === 'MKCOL' && !path.endsWith('/') ? path + '/' : path;
    if (isLocked(resource)) throw new NextcloudSyncLock(resource);
    const response = await request(path, method, body, headers);
    if (response.status !== 423 && response.status !== 403) return response;
    void response.body?.cancel().catch(() => {});
    resources.set(resource, { method, status: response.status });
    throw new NextcloudSyncLock(resource, response.status);
  }
  async function defer(operation) {
    try {
      return await operation();
    } catch (error) {
      if (!(error instanceof NextcloudSyncLock)) throw error;
      if (!isLocked(error.resource)) resources.set(error.resource, { method: 'PROPFIND', status: error.status });
      return null;
    }
  }
  function status(listing) {
    if (!resources.size) return '';
    const actions = { GET: 'reading', HEAD: 'checking', PUT: 'saving', MOVE: 'renaming',
      DELETE: 'deleting', MKCOL: 'creating', PROPFIND: 'checking' };
    const groups = [];
    for (const status of [423, 403]) {
      const entries = [...resources].filter(([, item]) => item.status === status);
      if (!entries.length) continue;
      const items = entries.slice(0, 2).map(([path, { method }]) => {
        const holder = status === 423 && listing?.get(path)?.lockHolder;
        return (actions[method] || 'syncing') + ' “' + (path || root + '/') + '”' +
          (holder ? ' (locked by ' + holder + ')' : '');
      });
      const more = entries.length > 2 ? ' and ' + (entries.length - 2) + ' more' : '';
      groups.push((status === 423 ? 'Nextcloud reported a lock (423)' : 'Nextcloud denied permission (403)') +
        ' while ' + items.join(', ') + more + '.');
    }
    return groups.join(' ') + ' Local changes are saved on this device. Sync will retry automatically.';
  }
  return { dav, defer, isLocked, status, block: (path, status) => resources.set(path, { method: 'PROPFIND', status }) };
}

async function readDavProperties(response, resource) {
  const doc = new DOMParser().parseFromString(await response.text(), 'application/xml');
  const invalid = new Error('Nextcloud returned an incomplete file listing. Your local changes are safe.');
  if (response.status !== 207 || doc.documentElement.localName !== 'multistatus' ||
      doc.documentElement.namespaceURI !== 'DAV:') throw invalid;
  const tagText = (element, tag, namespace = 'DAV:') =>
    element.getElementsByTagNameNS(namespace, tag)[0]?.textContent?.trim();
  return Array.from(doc.getElementsByTagNameNS('DAV:', 'response'), row => {
    const href = tagText(row, 'href');
    const successful = [...row.getElementsByTagNameNS('DAV:', 'propstat')]
      .filter(stat => /\s200(?:\s|$)/.test(tagText(stat, 'status') ?? ''));
    if (!successful.length) {
      const status = [...row.getElementsByTagNameNS('DAV:', 'status')]
        .map(element => /\s(403|423)(?:\s|$)/.exec(element.textContent ?? '')?.[1]).find(Boolean);
      if (status && href) return { blocked: Number(status),
        absolute: decodeURIComponent(new URL(href, location.origin).pathname).replace(/\/$/, '') };
    }
    if (!href || !successful.length) throw invalid;
    const property = (tag, namespace) => successful.map(stat => tagText(stat, tag, namespace)).find(Boolean);
    const lockProperty = tag => property(tag, 'http://nextcloud.org/ns');
    const app = lockProperty('lock-owner-editor');
    const lockHolder = /^(1|true)$/i.test(lockProperty('lock') || '') &&
      ((lockProperty('lock-owner-type') === '1' && (app === 'text' ? 'Nextcloud Text' : app)) ||
        lockProperty('lock-owner-displayname'));
    return {
      lockHolder,
      absolute: decodeURIComponent(new URL(href, location.origin).pathname).replace(/\/$/, ''),
      directory: successful.some(stat => stat.getElementsByTagNameNS('DAV:', 'collection').length),
      etag: property('getetag'),
      modified: Date.parse(property('getlastmodified')) || undefined,
      fileId: property('id', 'http://owncloud.org/ns') ?? property('fileid', 'http://owncloud.org/ns'),
      size: Number(property('getcontentlength'))
    };
  });
}

async function readSyncListing(context) {
  const { rootPath, dav, check, locks, verifiedFolders } = context;
  const listing = new Map();
  const folders = [''];
  const invalid = new Error('Nextcloud returned an incomplete file listing. Your local changes are safe.');
  for (const folder of folders) {
    const entries = await locks.defer(async () => {
      const response = await check(await dav(folder, 'PROPFIND', davMetadataRequest(),
        { Depth: '1', 'Content-Type': 'application/xml' }));
      return readDavProperties(response, folder);
    });
    if (!entries) {
      context.listingComplete = false;
      continue;
    }
    const prefix = rootPath + folder;
    let foundFolder = false;
    for (const { absolute, ...entry } of entries) {
      if (absolute === prefix.slice(0, -1)) {
        if (entry.blocked) {
          locks.block(folder, entry.blocked);
          context.listingComplete = false;
          foundFolder = true;
        } else foundFolder = entry.directory;
        continue;
      }
      if (!absolute.startsWith(prefix) || absolute.slice(prefix.length).includes('/')) throw invalid;
      const path = ip(absolute.slice(rootPath.length));
      if (entry.blocked) {
        locks.block(path, entry.blocked);
        context.listingComplete = false;
        continue;
      }
      if (listing.has(path)) throw invalid;
      if (entry.directory) folders.push(path + '/');
      listing.set(path, { ...entry, path });
      if (listing.size > 10_000) throw new Error('This folder has more than 10,000 files. Choose a smaller notes folder.');
    }
    if (!foundFolder) throw invalid;
    verifiedFolders.add(folder);
  }
  return new Map([...listing].filter(([, entry]) => !entry.directory));
}

function syncResponseETag(headers) {
  return ['X-Notes-ETag', 'ETag'].map(name => headers.get(name)).find(exactTitleTag);
}

async function getSyncNoteMetadata({ rootPath, dav, check }, path) {
  const response = await dav(path, 'PROPFIND', davMetadataRequest(),
    { Depth: '0', 'Content-Type': 'application/xml' });
  if (response.status === 404 || response.status === 405 || response.status === 501) return;
  await check(response);
  const entries = await readDavProperties(response, path);
  const entry = entries.find(item => item.absolute === rootPath + path);
  if (entry?.blocked) throw new NextcloudSyncLock(path, entry.blocked);
  return entry && !entry.directory && exactTitleTag(entry.etag) ? entry : undefined;
}

async function getSyncNote(context, path) {
  const { dav, check } = context;
  const response = await dav(path);
  if (response.status === 404) return null;
  await check(response);
  const etag = syncResponseETag(response.headers);
  if (response.status === 200 && etag)
    return { body: await response.text(), etag, fileId: response.headers.get('OC-FileId') ?? undefined };
  void response.body?.cancel().catch(() => {});

  // Some proxies strip or weaken the GET ETag. Use the WebDAV property only
  // when a conditional download is bracketed by matching metadata reads.
  for (let attempt = 0; attempt < 2; attempt++) {
    const before = await getSyncNoteMetadata(context, path);
    if (!before) return;
    const download = await dav(path, 'GET', undefined, { 'If-Match': before.etag });
    if (download.status === 412 || download.status === 404) {
      void download.body?.cancel().catch(() => {});
      continue;
    }
    await check(download);
    if (download.status !== 200) {
      void download.body?.cancel().catch(() => {});
      return;
    }
    const body = await download.text();
    const actualTag = syncResponseETag(download.headers);
    if (actualTag) return { body, etag: actualTag,
      fileId: download.headers.get('OC-FileId') ?? (actualTag === before.etag ? before.fileId : undefined) };
    const after = await getSyncNoteMetadata(context, path);
    if (after?.etag === before.etag && after.fileId === before.fileId)
      return { body, etag: after.etag, fileId: after.fileId };
  }
}

function sameNoteRevision(before, after) {
  return after && before.rev === after.rev && before.path === after.path &&
    before.etag === after.etag && before.dirty === after.dirty && before.deleted === after.deleted;
}

async function updateSyncNote(context, note, changes) {
  const { db, cleared } = context;
  return db.transaction('rw', db.notes, async () => {
    if (cleared() || !sameNoteRevision(note, await db.notes.get(note.id))) return;
    await db.notes.update(note.id, changes);
    return { ...note, ...changes };
  });
}

async function saveSyncedNote(context, note, body, etag, fileId) {
  const { db, cleared, account } = context;
  await db.transaction('rw', db.notes, async () => {
    const latest = await db.notes.get(note.id);
    if (cleared() || !latest || latest.path !== note.path || latest.etag !== note.etag) return;
    if (sameNoteRevision(note, latest)) {
      await db.notes.update(note.id, { body, etag, account, dirty: false,
        baseBody: etag ? body : undefined, mergePending: undefined,
        remoteFileId: etag ? fileId ?? latest.remoteFileId : undefined,
        rev: latest.rev + Number(latest.body !== body) });
    } else {
      // The editor advanced during this write. Reconcile its next save against
      // the text it was editing so it cannot undo changes merged into this upload.
      await db.notes.update(note.id, { etag, account, dirty: true,
        baseBody: etag ? note.body : undefined, mergePending: body !== note.body || undefined,
        remoteFileId: etag ? fileId ?? latest.remoteFileId : undefined });
    }
  });
}

async function keepNoteConflict(context, note, remote, entry) {
  const { db, cleared, account } = context;
  return db.transaction('rw', db.notes, async () => {
    const latest = await db.notes.get(note.id);
    if (cleared() || !sameNoteRevision(note, latest)) return false;
    if (!note.deleted) {
      const id = crypto.randomUUID();
      await db.notes.add({ ...latest, id, path: newConflictPath(note.path, id), rev: 1,
        account, etag: undefined, baseBody: undefined, remoteFileId: undefined,
        mergePending: undefined, titleBasedPath: false, titleMove: undefined, moveTargetId: undefined });
      await db.notes.filter(source => source.deleted && source.moveTargetId === note.id).modify({ moveTargetId: id });
    }
    await db.notes.update(note.id, { body: remote?.body ?? note.body, deleted: !remote,
      etag: remote?.etag, baseBody: remote?.body, mergePending: undefined, account,
      remoteFileId: remote?.fileId ?? (remote && remote.etag === entry?.etag ? entry.fileId : undefined),
      dirty: false, titleMove: undefined,
      updated: Date.now(), rev: latest.rev + 1 });
    return true;
  });
}

async function pushSyncNote(context, note, listing) {
  const { dav, check, ensureFolder, cleared, db, unverified } = context;
  const entry = listing.get(note.path);
  // A known remote file could have moved into a folder omitted from this listing.
  if (!context.listingComplete && !entry && (note.etag || note.remoteFileId)) return null;
  let etag = exactTitleTag(note.etag) ? note.etag : null;
  let body = note.body;
  if (note.deleted && !etag) {
    if (note.etag || note.remoteFileId) unverified.add(note.path);
    else await saveSyncedNote(context, note, body, undefined);
    return null;
  }
  if (!note.deleted) await ensureFolder(note.path);
  for (let attempt = 0; attempt < 4 && !cleared(); attempt++) {
    if (!sameNoteRevision(note, await db.notes.get(note.id))) return null;
    // Resolve existing files before asking Nextcloud for a write lock. A fresh
    // installation queues its demo note before it knows the server's revision.
    const needsComparison = !note.deleted && entry && (!etag || note.body === note.baseBody || entry.lockHolder);
    if (attempt || needsComparison || note.mergePending || (etag && entry && entry.etag !== etag) ||
        (etag && entry?.fileId && note.remoteFileId && entry.fileId !== note.remoteFileId)) {
      const remote = await getSyncNote(context, note.path);
      if (remote === undefined) {
        unverified.add(note.path);
        return null;
      }
      if (!remote && note.deleted) {
        await saveSyncedNote(context, note, body, undefined);
        return null;
      }
      const fileId = remote?.fileId ?? (remote && remote.etag === entry?.etag ? entry.fileId : undefined);
      const replacement = fileId && note.remoteFileId && fileId !== note.remoteFileId;
      const untouchedWelcome = note.id === 'welcome' && note.path === 'Welcome.md' &&
        note.rev === 1 && !note.etag && !note.remoteFileId && note.baseBody === undefined && note.body === UP;
      if (remote && !note.deleted && (body === remote.body || untouchedWelcome)) {
        await saveSyncedNote(context, note, remote.body, remote.etag, fileId);
        return null;
      }
      const unchangedDeletion = note.deleted && remote?.etag === etag && !replacement;
      if (remote && !note.deleted && !replacement) {
        body = mergeMarkdown(note.baseBody, note.body, remote.body);
        if (body !== null && body === remote.body) {
          await saveSyncedNote(context, note, body, remote.etag, fileId);
          return null;
        }
      }
      if (!remote && !etag && !note.etag) {
        body = note.body;
      } else if (!remote || (note.deleted && !unchangedDeletion) || replacement || body === null) {
        if (await keepNoteConflict(context, note, remote, entry)) return note.deleted ? 'deletion' : 'note';
        return null;
      }
      etag = remote?.etag ?? null;
    }

    const response = await dav(note.path, note.deleted ? 'DELETE' : 'PUT',
      note.deleted ? undefined : body, {
        ...(etag ? { 'If-Match': etag } : { 'If-None-Match': '*' }),
        'Content-Type': 'text/markdown; charset=utf-8'
      });
    if (response.status === 412 || response.status === 404) continue;
    await check(response);
    const storedTag = syncResponseETag(response.headers);
    if (!note.deleted && !storedTag) continue;
    await saveSyncedNote(context, note, body, note.deleted ? undefined : storedTag,
      response.headers.get('OC-FileId') ?? undefined);
    return null;
  }
  return null;
}

async function pullSyncNotes(context, listing) {
  const { db, cleared, account, dav, check, parser, unverified } = context;
  const remoteFiles = new Map([...listing].filter(([path]) => isSyncedNotePath(path)));
  const byFileId = new Map([...remoteFiles.values()].filter(file => file.fileId).map(file => [file.fileId, file]));
  const localNotes = await db.notes.toArray();
  const moved = new Set();
  const activePaths = new Set(localNotes.filter(note => !note.deleted || note.dirty).map(note => note.path));
  for (const note of localNotes) {
    const entry = byFileId.get(note.remoteFileId);
    if (note.titleMove || context.locks.isLocked(note.path) || !entry || entry.path === note.path || activePaths.has(entry.path) ||
        note.account !== account || (note.deleted && !note.dirty)) continue;
    const changes = { path: entry.path, rev: note.rev + 1,
      titleBasedPath: downloadFollowsHeading(entry.path, note.baseBody ?? note.body, parser) === true };
    if (!note.deleted && titlePathParts(note.path).folder !== titlePathParts(entry.path).folder) {
      let body = note.body;
      if (!entry.etag || entry.etag !== note.etag) {
        const remote = await context.locks.defer(() => getSyncNote(context, entry.path));
        if (!remote || (remote.fileId && remote.fileId !== note.remoteFileId)) {
          context.unverified.add(entry.path);
          // Keep the original record until the new location can be verified.
          context.skippedMoves.add(note.id);
          context.skippedMovePaths.add(entry.path);
          continue;
        }
        const merged = note.dirty ? mergeMarkdown(note.baseBody, body, remote.body) : remote.body;
        if (merged !== null) {
          body = merged;
          changes.baseBody = remote.body;
          changes.etag = remote.etag;
          changes.mergePending = undefined;
        }
      }
      changes.body = rewriteAttachmentLinks({ ...note, body }, entry.path);
      changes.dirty = note.dirty || changes.body !== (changes.baseBody ?? note.body);
    }
    if (await updateSyncNote(context, note, changes)) {
      activePaths.delete(note.path);
      activePaths.add(entry.path);
      moved.add(note.id);
    }
  }

  // Rank active records ahead of historic Bin entries that used the same path.
  const current = await db.notes.toArray();
  const stagedDestinations = new Set(current.filter(note => note.account === account && note.titleMove)
    .map(note => note.titleMove.path));
  const byPath = new Map();
  for (const note of current.sort((a, b) => a.updated - b.updated)) {
    if (note.account && note.account !== account) continue;
    if (!byPath.has(note.path) || !note.deleted || note.dirty) byPath.set(note.path, note);
  }
  for (const entry of remoteFiles.values()) {
    if (cleared()) return;
    const note = byPath.get(entry.path);
    if (context.skippedMovePaths.has(entry.path) || note?.dirty || note?.titleMove || stagedDestinations.has(entry.path)) continue;
    if (note && !note.deleted && note.etag && note.etag === entry.etag &&
        (!note.remoteFileId || !entry.fileId || note.remoteFileId === entry.fileId)) {
      if (note.baseBody !== note.body || (!note.remoteFileId && entry.fileId) || !note.account)
        await updateSyncNote(context, note, { baseBody: note.body, remoteFileId: entry.fileId ?? note.remoteFileId, account });
      continue;
    }
    const remote = await context.locks.defer(() => getSyncNote(context, entry.path));
    if (remote === undefined) unverified.add(entry.path);
    if (!remote) continue;
    const changes = { body: remote.body, etag: remote.etag, baseBody: remote.body, deleted: false, dirty: false,
      mergePending: undefined, account, updated: entry.modified ?? note?.updated ?? 0,
      remoteFileId: remote.fileId ?? (remote.etag === entry.etag ? entry.fileId : undefined) };
    if (note) {
      await updateSyncNote(context, note, { ...changes, rev: note.rev + 1,
        ...(moved.has(note.id) ? { titleBasedPath: downloadFollowsHeading(entry.path, remote.body, parser) === true } : {}) });
    } else {
      await db.transaction('rw', db.notes, async () => {
        if (cleared() || await db.notes.where('path').equals(entry.path).count()) return;
        await db.notes.add({ ...changes, id: crypto.randomUUID(), path: entry.path, rev: 1,
          titleBasedPath: downloadFollowsHeading(entry.path, remote.body, parser) });
      });
    }
  }
  if (!context.listingComplete) return;
  for (const note of current) {
    if (cleared()) return;
    if (context.skippedMoves.has(note.id) || note.account !== account || note.dirty || note.deleted || note.titleMove ||
        !note.etag || remoteFiles.has(note.path)) continue;
    // A file may have been moved into a different folder while we traversed it.
    const response = await context.locks.defer(() => dav(note.path, 'HEAD'));
    if (!response) continue;
    if (response.status === 404) {
      await updateSyncNote(context, note, { deleted: true, etag: undefined, baseBody: undefined,
        remoteFileId: undefined, rev: note.rev + 1 });
    } else {
      await check(response);
    }
  }
}

function newAttachmentPath(path) {
  const name = path.split('/').pop();
  const extension = name.match(/\.[a-z0-9]{1,12}$/i)?.[0] ?? '';
  const stem = extension ? name.slice(0, -extension.length) : name;
  return 'attachments/' + crypto.randomUUID() + '-' + utf8Prefix(stem, 200) + extension;
}

async function cacheSyncAttachment(context, path, response, previous, requestedTag) {
  const { db, cleared, account } = context;
  const blob = await response.blob();
  const etag = syncResponseETag(response.headers) ?? requestedTag;
  return db.transaction('rw', db.attachments, async () => {
    if (cleared()) return;
    const latest = await db.attachments.get(path);
    if (latest?.dirty || latest?.etag !== previous?.etag || (latest && !previous)) return latest;
    const file = { path, blob, etag, account, dirty: false };
    await db.attachments.put(file);
    return file;
  });
}

async function pushSyncAttachment(context, file) {
  const { db, dav, check, ensureFolder, cleared, account, parser } = context;
  await ensureFolder(file.path);
  const response = await dav(file.path, 'PUT', file.blob, {
    'If-None-Match': '*', 'Content-Type': file.blob.type || 'application/octet-stream'
  });
  if (response.status !== 412) {
    await check(response);
    if (!cleared()) await db.attachments.update(file.path, {
      dirty: false, etag: syncResponseETag(response.headers), account
    });
    return false;
  }

  // The existing remote bytes belong to a different file. Keep them at their
  // original URL and move pending references to a unique copy of the local file.
  const path = newAttachmentPath(file.path);
  const pending = await db.notes.toArray();
  const rewrites = pending.filter(note => note.dirty && !note.deleted &&
    attachmentReferences(note, parser).has(file.path))
    .map(note => ({ note, body: rewriteAttachmentLinks(note, note.path, file.path, path) }));
  if (rewrites.some(({ note, body }) => body === note.body ||
      attachmentReferences({ ...note, body }, parser).has(file.path))) {
    context.unresolvedLinks.add(file.path);
    return false;
  }
  return db.transaction('rw', db.attachments, db.notes, async () => {
    if (cleared() || !(await db.attachments.get(file.path))?.dirty) return false;
    for (const { note } of rewrites)
      if (!sameNoteRevision(note, await db.notes.get(note.id))) return false;
    await db.attachments.add({ ...file, path, account, etag: undefined });
    await db.attachments.delete(file.path);
    for (const { note, body } of rewrites)
      await db.notes.update(note.id, { body, rev: note.rev + 1, updated: Date.now() });
    return true;
  });
}

async function refreshSyncAttachments(context, listing) {
  const { db, dav, check, cleared, account, parser } = context;
  const cached = new Map((await db.attachments.toArray()).map(file => [file.path, file]));
  const wanted = new Set(cached.keys());
  let lastYield = performance.now();
  for (const note of await db.notes.toArray()) {
    if (performance.now() - lastYield >= 12) {
      await new Promise(resolve => setTimeout(resolve, 0));
      if (cleared()) return;
      lastYield = performance.now();
    }
    if (!note.deleted && (!note.account || note.account === account))
      for (const path of attachmentReferences(note, parser)) wanted.add(path);
  }
  let changed = false;
  for (const path of wanted) {
    if (cleared()) break;
    const file = cached.get(path);
    if (file?.dirty || (file?.account && file.account !== account)) continue;
    const entry = listing.get(path);
    if (entry && file?.etag && file.etag === entry.etag) continue;
    if (!entry && (!file || !context.listingComplete)) continue;
    // Large cloud files can still be opened on demand.
    if (!file && entry?.size > 21 * 1024 * 1024) continue;
    const tag = entry && exactTitleTag(entry.etag) ? entry.etag : undefined;
    const response = await context.locks.defer(() => dav(path, entry ? 'GET' : 'HEAD', undefined,
      tag ? { 'If-Match': tag } : undefined));
    if (!response || response.status === 412) continue;
    if (response.status === 404) {
      if (!file) continue;
      await db.transaction('rw', db.attachments, async () => {
        const latest = await db.attachments.get(path);
        if (!cleared() && latest && !latest.dirty && latest.etag === file.etag) {
          await db.attachments.delete(path);
          changed = true;
        }
      });
    } else if (entry) {
      await check(response);
      if (await cacheSyncAttachment(context, path, response, file, tag)) changed = true;
    } else {
      await check(response);
    }
  }
  if (changed) window.dispatchEvent(new Event('gregle-attachments-updated'));
}

async function readNoteAttachment(path) {
  const cached = await We.attachments.get(path);
  if (cached || !navigator.onLine) return cached;
  const response = await xu(path);
  if (!response.ok) return;
  return cacheSyncAttachment({ db: We, cleared: ps, account: localStorage.getItem('notes-account') },
    path, response, undefined);
}

function GP() {
  return withHeadingSyncLock(syncNotesOnce);
}

async function syncNotesOnce() {
  if (ps()) return 'Saved on this device';
  if (syncAbortController) return 'Sync already in progress';
  if (!navigator.onLine) return 'Offline · saved on this device';
  syncAbortController = Ra = new AbortController();
  try {
    const session = await N4();
    if (!session.connected || !session.account) return 'Saved on this device';
    const { account } = session;
    const previous = localStorage.getItem('notes-account');
    if (previous && previous !== account)
      throw new Error('This library belongs to another Nextcloud folder. Export your notes before switching accounts.');
    localStorage.setItem('notes-account', account);

    const locks = nextcloudSyncLocks(xu, session.folder);
    const verifiedFolders = new Set();
    const ensureFolder = async path => {
      let folder = '';
      for (const part of path.split('/').slice(0, -1)) {
        folder += part + '/';
        if (verifiedFolders.has(folder)) continue;
        const response = await locks.dav(folder, 'MKCOL');
        if (response.status !== 405) await L0(response);
        verifiedFolders.add(folder);
      }
    };
    const rootPath = '/remote.php/dav/files/' + session.username + '/' + session.folder + '/';
    const unverified = new Set();
    const context = { db: We, account, dav: locks.dav, check: L0, cleared: ps, ensureFolder,
      parser: Ln, rootPath, unverified, verifiedFolders, locks, unresolvedLinks: new Set(), skippedMoves: new Set(), skippedMovePaths: new Set(), listingComplete: true };
    await prepareHeadingSync(We, locks.dav, account, ps, locks.defer);
    const listing = await readSyncListing(context);
    if (locks.isLocked('')) return locks.status();
    await pullSyncNotes(context, listing);

    let noteCopies = 0;
    let attachmentCopies = 0;
    let preservedDeletions = 0;
    const attachments = (await We.attachments.toArray()).filter(file => file.dirty);
    const initialAttachmentPaths = new Set(attachments.map(file => file.path));
    for (const file of attachments) {
      if (ps()) break;
      if (file.account && file.account !== account)
        throw new Error('Account mismatch. Local attachments have been preserved.');
      if (await locks.defer(() => pushSyncAttachment(context, file))) attachmentCopies++;
    }
    for (const file of await We.attachments.toArray()) {
      if (ps()) break;
      if (file.dirty && !initialAttachmentPaths.has(file.path) && await locks.defer(() => pushSyncAttachment(context, file))) attachmentCopies++;
    }
    const queuedAttachments = new Set((await We.attachments.toArray()).filter(file => file.dirty).map(file => file.path));
    const pending = await We.notes.toArray();
    const initialNoteIds = new Set(pending.map(note => note.id));
    for (const original of pending) {
      if (ps()) break;
      if (!original.dirty || original.deleted || context.skippedMoves.has(original.id) || original.titleMove || locks.isLocked(original.path)) continue;
      if (original.account && original.account !== account)
        throw new Error('Account mismatch. Local notes have been preserved.');
      const note = await prepareQueuedConflict(original, We, ps);
      if (!note || (!note.deleted && queuedAttachments.size && [...attachmentReferences(note, Ln)].some(path => queuedAttachments.has(path)))) continue;
      const result = await locks.defer(() => pushSyncNote(context, note, listing));
      if (result === 'note') noteCopies++;
    }

    if (noteCopies) {
      for (const note of await We.notes.toArray()) {
        if (ps()) break;
        if (!note.dirty || initialNoteIds.has(note.id) || !conflictSuffixes(note.path.split('/').pop().slice(0, -3))) continue;
        if (!queuedAttachments.size || ![...attachmentReferences(note, Ln)].some(path => queuedAttachments.has(path)))
          await locks.defer(() => pushSyncNote(context, note, listing));
      }
    }
    // Newer clients persist the destination ID. Older clients left two
    // independent records, so defer their deletes until every new file is safe.
    const afterUploads = await We.notes.toArray();
    const byId = new Map(afterUploads.map(note => [note.id, note]));
    const pendingCreate = afterUploads.some(note => !note.deleted && note.dirty && !exactTitleTag(note.etag));
    for (const note of afterUploads) {
      if (ps()) break;
      if (!note.deleted || !note.dirty || note.titleMove || locks.isLocked(note.path)) continue;
      if (note.account && note.account !== account) throw new Error('Account mismatch. Local notes have been preserved.');
      let target = note;
      const visited = new Set();
      while (target?.moveTargetId && !visited.has(target.id)) {
        visited.add(target.id);
        target = byId.get(target.moveTargetId);
      }
      if (note.moveTargetId) {
        if (!target || target.dirty || (target.deleted ? !target.explicitDelete : !exactTitleTag(target.etag))) continue;
      } else if (!note.explicitDelete && pendingCreate) continue;
      if (await locks.defer(() => pushSyncNote(context, note, listing)) === 'deletion') preservedDeletions++;
    }
    await syncHeadingNames(We, locks.dav, account, ps, Ln, locks);
    await refreshSyncAttachments(context, listing);
    if (ps()) return 'Saved on this device';
    const lockStatus = locks.status(listing);
    if (lockStatus || noteCopies || attachmentCopies || preservedDeletions || unverified.size || context.unresolvedLinks.size) {
      const results = [];
      if (lockStatus) results.push(lockStatus);
      if (context.unresolvedLinks.size) results.push('Attachment conflict queued. Check the links to “' +
        [...context.unresolvedLinks][0] + '”.');
      if (unverified.size) results.push(unverified.size === 1 ?
        'Could not verify one note’s Nextcloud version. Local changes are safe.' :
        'Could not verify ' + unverified.size + ' notes’ Nextcloud versions. Local changes are safe.');
      if (noteCopies) results.push(noteCopies + (noteCopies === 1 ? ' note conflict copy saved' : ' note conflict copies saved'));
      if (attachmentCopies) results.push(attachmentCopies + (attachmentCopies === 1 ? ' attachment conflict copy saved' : ' attachment conflict copies saved'));
      if (preservedDeletions) results.push(preservedDeletions === 1 ?
        'Kept a remotely edited note in your library' : 'Kept ' + preservedDeletions + ' remotely edited notes in your library');
      return results.join(' · ');
    }
    const queued = (await We.notes.toArray()).some(note => note.dirty) ||
      (await We.attachments.toArray()).some(file => file.dirty);
    return queued ? 'Changes queued for next sync' : 'All changes synced';
  } finally {
    syncAbortController = Ra = null;
  }
}


function patchBidirectionalSync(source) {
  const start = source.indexOf('function VP(n,e){');
  const end = source.indexOf('let q4=[],XS=[];', start);
  if (start < 0 || end < 0) return source;

  const helpers = [
    conflictSuffixes, boundedConflictPath, newConflictPath, prepareQueuedConflict,
    markdownChanges, mergeMarkdown, isAttachmentPath, isSyncedNotePath, noteAttachmentPath, attachmentReferences,
    mapMarkdownDestinations, rewriteAttachmentLinks, davMetadataRequest, NextcloudSyncLock, nextcloudSyncLocks, readDavProperties, readSyncListing,
    syncResponseETag, getSyncNoteMetadata, getSyncNote, sameNoteRevision, updateSyncNote,
    saveSyncedNote, keepNoteConflict, pushSyncNote, pullSyncNotes, newAttachmentPath,
    cacheSyncAttachment, pushSyncAttachment, refreshSyncAttachments, readNoteAttachment, GP, syncNotesOnce
  ].map(helper => helper.toString()).join('\n');
  const patches = [
    ['lt.includes("conflict")&&fe(lt+". Both versions are in your library.")',
      '/conflict|remotely edited|Could not verify|Nextcloud reported a lock|Nextcloud denied permission/.test(lt)&&fe(lt)'],
    ['return addEventListener("focus",ge),()=>{clearInterval(Z),removeEventListener("focus",ge)}',
      'return addEventListener("focus",ge),addEventListener("online",ge),()=>{clearInterval(Z),removeEventListener("focus",ge),removeEventListener("online",ge)}'],
    ['let g=await We.attachments.get(p);if(!g&&navigator.onLine){const y=await xu(p);if(!y.ok)return;const S=await y.blob();g={path:p,blob:S,dirty:!1},await We.attachments.put(g)}',
      'const g=await readNoteAttachment(p);'],
    ['const p=await We.attachments.get(d);if(p){fh(p.blob,d.split("/").pop());return}const g=await xu(d);if(!g.ok)throw new Error("Attachment unavailable. Connect Nextcloud and try again.");const y=await g.blob();await We.attachments.put({path:d,blob:y,dirty:!1}),fh(y,d.split("/").pop())',
      'const file=await readNoteAttachment(d);if(!file)throw new Error("Attachment unavailable.");fh(file.blob,d.split("/").pop())'],
    ['function pq({body:n,path:e,onTagClick:t,iconRevision:r}){const i=Ce.useRef(null);',
      'function pq({body:n,path:e,onTagClick:t,iconRevision:r}){const i=Ce.useRef(null),[attachmentRevision, refreshAttachments]=Ce.useState(0);Ce.useEffect(()=>{const refresh=()=>refreshAttachments(value=>value+1);window.addEventListener("gregle-attachments-updated",refresh);return()=>window.removeEventListener("gregle-attachments-updated",refresh)},[]);'],
    ['},[n,e,r]),M.jsx("article",{ref:i,className:"prose"',
      '},[n,e,r,attachmentRevision]),M.jsx("article",{ref:i,className:"prose"'],
    ['const Rt="attachments/"+crypto.randomUUID()+"-"+Z.name.replace(/[^\\p{L}\\p{N}._-]/gu,"_");',
      'const Rt=newAttachmentPath(Z.name.replace(/[^\\p{L}\\p{N}._-]/gu,"_"));'],
    ['if(ip(Rt),/\\.md$/i.test(Rt)){',
      'if(ip(Rt),isSyncedNotePath(Rt)){'],
    ['const Z=ip(hi.endsWith(".md")?hi:hi+".md");if(Z===y.path)',
      'const Z=ip(hi.endsWith(".md")?hi:hi+".md");if(!isSyncedNotePath(Z))throw new Error("This filename is reserved for uploaded attachments. Choose a different note name.");if(Z===y.path)'],
    ['{deleted:!0,dirty:!0,rev:ge.rev+1,updated:Date.now()}', '{deleted:!0,dirty:!0,explicitDelete:!0,moveTargetId:void 0,rev:ge.rev+1,updated:Date.now()}'],
    ['{deleted:!y.deleted,dirty:!0,rev:y.rev+1', '{deleted:!y.deleted,dirty:!0,explicitDelete:!y.deleted,moveTargetId:void 0,rev:y.rev+1'],
    ['{deleted:!Rt.deleted,dirty:!0,rev:Rt.rev+1', '{deleted:!Rt.deleted,dirty:!0,explicitDelete:!Rt.deleted,moveTargetId:void 0,rev:Rt.rev+1'],
    ['await We.notes.add(lt),await We.notes.update(ge.id,{deleted:!0,dirty:!0,rev:ge.rev+1})',
      'await We.notes.add(lt),await We.notes.update(ge.id,{deleted:!0,dirty:!0,moveTargetId:lt.id,rev:ge.rev+1})'],
    ['path:Z,etag:void 0,dirty:!0,deleted:!1,rev:1,titleBasedPath:!1,titleMove:void 0};',
      'path:Z,body:rewriteAttachmentLinks(ge,Z),explicitDelete:void 0,moveTargetId:void 0,etag:void 0,baseBody:void 0,remoteFileId:void 0,mergePending:void 0,dirty:!0,deleted:!1,rev:1,titleBasedPath:!1,titleMove:void 0};'],
  ];
  if (!patches.every(([before]) => source.includes(before))) return source;
  const updated = source.slice(0, start) + 'let syncAbortController=null;\n' + helpers + '\n' + source.slice(end);
  return patches.reduce((result, [before, after]) => result.replace(before, () => after), updated);
}

const headingSyncClient = "const legacyUntitledPath = /(?:^|\\/)Untitled-[a-f0-9]{8}\\.md$/i;\nconst legacyUntitledHeading = /^# Untitled note[ \\t]*(?:\\r?\\n|$)(?:[ \\t]*\\r?\\n)*/;\nfunction followsHeading(note) {\n    return note.titleBasedPath ?? legacyUntitledPath.test(note.path);\n}\nfunction withHeadingSyncLock(sync) {\n    if (!navigator.locks)\n        return sync();\n    return navigator.locks.request('gregle-notes-webdav-sync', { ifAvailable: true }, lock => lock ? sync() : 'Sync already in progress');\n}\nfunction editableNoteBody(note) {\n    if (note.titleBasedPath !== undefined || !legacyUntitledPath.test(note.path))\n        return note.body;\n    return note.body.replace(legacyUntitledHeading, '');\n}\nfunction utf8Prefix(value, limit) {\n    const encoder = new TextEncoder();\n    let result = '';\n    let remaining = limit;\n    for (const character of value) {\n        remaining -= encoder.encode(character).length;\n        if (remaining < 0)\n            break;\n        result += character;\n    }\n    return result;\n}\nfunction headingFileStem(note, parser) {\n    const body = editableNoteBody(note).replace(/^---\\r?\\n[\\s\\S]*?\\r?\\n---(?:\\r?\\n|$)/, '');\n    const tokens = parser.parse(body, {});\n    const inlineText = (index) => (tokens[index]?.children ?? []).map(token => {\n        if (token.type === 'softbreak' || token.type === 'hardbreak')\n            return '\\n';\n        return ['text', 'code_inline', 'math_inline', 'note_tag'].includes(token.type) ? token.content : '';\n    }).join('').trim();\n    const headings = tokens.flatMap((token, index) => token.type === 'heading_open' && token.level === 0 ? [inlineText(index + 1)] : []);\n    const fallback = tokens.flatMap((token, index) => token.type === 'paragraph_open' ? [inlineText(index + 1).split('\\n')[0]] : []);\n    const title = headings.find(Boolean) || fallback.find(Boolean) || '';\n    return utf8Prefix(title.normalize('NFC')\n        .replace(/[\\x00-\\x1f\\x7f]/g, ' ')\n        .replace(/[\\\\/:*?\"<>|]+/g, ' – ')\n        .replace(/\\s+/g, ' ')\n        .replace(/^[ .–]+|[ .–]+$/g, ''), 230).trimEnd();\n}\nfunction titlePathParts(path) {\n    const slash = path.lastIndexOf('/');\n    return { folder: path.slice(0, slash + 1), name: path.slice(slash + 1) };\n}\nfunction matchesHeadingPath(path, stem) {\n    const { name } = titlePathParts(path);\n    return name === stem + '.md' ||\n        (name.startsWith(stem) && /^ \\((?:[2-9]|\\d{2,})\\)\\.md$/.test(name.slice(stem.length)));\n}\nfunction exactTitleTag(value) {\n    return !!value && /^\"[\\x21\\x23-\\x7e\\x80-\\xff]*\"$/.test(value);\n}\nasync function titleDigest(body) {\n    const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body)));\n    return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');\n}\nfunction encodedTitleMovePath(path) {\n    return path.split('/').map(encodeURIComponent).join('/');\n}\nfunction checkTitleMoveResponse(response) {\n    if (!response.ok)\n        throw new Error(response.status === 401\n            ? 'Your Nextcloud session has expired. Reconnect in Settings.'\n            : 'Nextcloud returned ' + response.status + ' while naming a note. Your changes are safe on this device.');\n}\nasync function settleTitleMove(db, note, isCleared, changes) {\n    await db.transaction('rw', db.notes, async () => {\n        if (isCleared())\n            return;\n        const latest = await db.notes.get(note.id);\n        if (!latest || latest.path !== note.path || latest.titleMove?.path !== note.titleMove?.path ||\n            latest.titleMove?.etag !== note.titleMove?.etag)\n            return;\n        await db.notes.update(note.id, { ...changes, titleMove: undefined });\n    });\n}\nasync function confirmTitleMove(note, db, dav, isCleared) {\n    const move = note.titleMove;\n    if (!move || isCleared())\n        return 'changed';\n    const result = await dav(note.path, 'MOVE', undefined, {\n        'If-Match': move.etag, 'X-Notes-Destination': encodedTitleMovePath(move.path)\n    });\n    if (result.ok) {\n        const tag = syncResponseETag(result.headers);\n        if (exactTitleTag(tag)) {\n            await settleTitleMove(db, note, isCleared, { path: move.path, etag: tag, titleBasedPath: true });\n            return 'moved';\n        }\n    }\n    else {\n        if (result.status !== 404 && result.status !== 412)\n            checkTitleMoveResponse(result);\n        const source = await dav(note.path, 'HEAD');\n        if (source.ok) {\n            let sameVersion = syncResponseETag(source.headers) === move.etag;\n            if (!exactTitleTag(syncResponseETag(source.headers))) {\n                const conditional = await dav(note.path, 'HEAD', undefined, { 'If-Match': move.etag });\n                if (!conditional.ok && conditional.status !== 412 && conditional.status !== 404)\n                    checkTitleMoveResponse(conditional);\n                sameVersion = conditional.ok;\n            }\n            await settleTitleMove(db, note, isCleared, {});\n            return sameVersion ? 'collision' : 'changed';\n        }\n        if (source.status !== 404)\n            checkTitleMoveResponse(source);\n    }\n    const stored = await dav(move.path);\n    if (stored.status !== 404)\n        checkTitleMoveResponse(stored);\n    const tag = syncResponseETag(stored.headers);\n    if (stored.ok && exactTitleTag(tag) && await titleDigest(await stored.text()) === move.digest) {\n        await settleTitleMove(db, note, isCleared, { path: move.path, etag: tag, titleBasedPath: true });\n        return 'moved';\n    }\n    if (result.ok && stored.ok) {\n        await settleTitleMove(db, note, isCleared, { path: move.path, etag: undefined, titleBasedPath: true });\n        return 'moved';\n    }\n    await settleTitleMove(db, note, isCleared, { etag: undefined, dirty: true });\n    return 'changed';\n}\nasync function prepareHeadingSync(db, dav, account, isCleared, defer) {\n    for (const note of await db.notes.toArray()) {\n        if (isCleared())\n            return;\n        if (note.account && note.account !== account)\n            continue;\n        if (note.titleMove && await defer(() => confirmTitleMove(note, db, dav, isCleared)) === null)\n            continue;\n        if (note.titleBasedPath !== undefined || note.deleted)\n            continue;\n        const body = editableNoteBody(note);\n        if (body === note.body || !body.trim())\n            continue;\n        await db.transaction('rw', db.notes, async () => {\n            if (isCleared())\n                return;\n            const latest = await db.notes.get(note.id);\n            if (!latest || latest.rev !== note.rev || latest.path !== note.path || latest.deleted)\n                return;\n            await db.notes.update(note.id, { body, dirty: true, rev: latest.rev + 1, titleBasedPath: true });\n        });\n    }\n}\nasync function syncHeadingNames(db, dav, account, isCleared, parser, locks) {\n    const notes = await db.notes.toArray();\n    const occupied = new Set(notes.filter(note => !note.deleted).map(note => note.path.toLowerCase()));\n    for (const note of notes) {\n        if (isCleared())\n            return;\n        if (note.titleMove || locks.isLocked(note.path) || note.deleted || note.dirty || !exactTitleTag(note.etag) || note.account !== account || !followsHeading(note))\n            continue;\n        const stem = headingFileStem(note, parser);\n        if (!stem || matchesHeadingPath(note.path, stem))\n            continue;\n        const { folder } = titlePathParts(note.path);\n        const digest = await titleDigest(note.body);\n        for (let number = 1; number <= 100; number++) {\n            const path = folder + stem + (number === 1 ? '' : ' (' + number + ')') + '.md';\n            if (occupied.has(path.toLowerCase()) && path.toLowerCase() !== note.path.toLowerCase())\n                continue;\n            const move = { path, etag: note.etag, digest };\n            const staged = await db.transaction('rw', db.notes, async () => {\n                if (isCleared())\n                    return false;\n                const latest = await db.notes.get(note.id);\n                if (!latest || latest.rev !== note.rev || latest.path !== note.path || latest.etag !== note.etag ||\n                    latest.deleted || latest.dirty || latest.titleMove || latest.titleBasedPath === false)\n                    return false;\n                await db.notes.update(note.id, { titleMove: move });\n                return true;\n            });\n            if (!staged)\n                break;\n            const result = await locks.defer(() => confirmTitleMove({ ...note, titleMove: move }, db, dav, isCleared));\n            if (result === 'moved')\n                occupied.delete(note.path.toLowerCase());\n            if (result !== 'changed')\n                occupied.add(path.toLowerCase());\n            if (result !== 'collision')\n                break;\n        }\n    }\n}\nfunction downloadFollowsHeading(path, body, parser) {\n    if (legacyUntitledPath.test(path))\n        return undefined;\n    const note = { path, body };\n    const stem = headingFileStem(note, parser);\n    return stem && matchesHeadingPath(path, stem) ? true : undefined;\n}\n"; // Generated from src/note-titles.ts.
const untitledPlaceholderStyles = ".document-area[data-untitled-placeholder] .rich-content > h1:only-child::before {\n  content: 'Untitled note';\n  position: absolute;\n  color: var(--muted);\n  pointer-events: none;\n}\n.document-area[data-untitled-placeholder] .cm-placeholder {\n  font-family: var(--notes-heading-font);\n  font-size: 1.95em;\n  font-weight: 650;\n}\n"; // Generated from src/editor-layout.css.

const starterHeadingClient = "function starterHeadingContent(body, enabled) {\n    return enabled && !body.trim()\n        ? { type: 'doc', content: [{ type: 'heading', attrs: { level: 1 } }] }\n        : body;\n}\nfunction isEmptyStarterHeading(doc) {\n    const heading = doc.firstChild;\n    return doc.childCount === 1 && heading?.type.name === 'heading' &&\n        heading.attrs.level === 1 && heading.content.size === 0;\n}\nfunction starterHeadingMarkdown(editor, enabled) {\n    return enabled && isEmptyStarterHeading(editor.state.doc) ? '' : editor.getMarkdown();\n}\nfunction exitEmptyStarterHeading(view, key, enabled) {\n    if (!enabled || key.key !== 'Enter' || key.isComposing || view.composing ||\n        key.shiftKey || key.altKey || key.ctrlKey || key.metaKey ||\n        !isEmptyStarterHeading(view.state.doc))\n        return false;\n    const { tr, schema } = view.state;\n    view.dispatch(tr.setNodeMarkup(0, schema.nodes.paragraph).setStoredMarks([]));\n    return true;\n}\nfunction startMarkdownHeading(transaction) {\n    const { doc } = transaction.startState;\n    if (!transaction.docChanged || !transaction.isUserEvent('input') || doc.lines !== 1 ||\n        doc.toString().trim())\n        return transaction;\n    const first = transaction.newDoc.line(1).text.trim();\n    if (!first || first.startsWith('#'))\n        return transaction;\n    return [transaction, { changes: { from: 0, insert: '# ' }, sequential: true }];\n}\n"; // Generated from src/starter-heading.ts.

function patchHeadingFilenames(source) {
  const patches = [
    ['async function qP(n=""){', headingSyncClient + '\nasync function qP(n=""){'],
    ['body:' + String.fromCharCode(96) + '# Untitled note\n\n' + String.fromCharCode(96) + ',updated:Date.now(),dirty:!0,rev:1',
      'body:"",updated:Date.now(),dirty:!1,rev:1,titleBasedPath:!0'],
    ['async function GP(){', 'function GP(){return withHeadingSyncLock(syncNotesOnceWithHeadingNames)}async function syncNotesOnceWithHeadingNames(){'],
    ['localStorage.setItem("notes-account",e);let r=0;', 'localStorage.setItem("notes-account",e);let r=0;await prepareHeadingSync(We,xu,e,ps,operation=>operation());'],
    ['const i=await IP(n),l=new Map', 'await syncHeadingNames(We,xu,e,ps,Ln,{isLocked:()=>false,defer:operation=>operation()});const i=await IP(n),l=new Map'],
    ['dirty:!1,rev:1,account:e})})}for(const o of await We.notes.toArray())',
      'dirty:!1,rev:1,account:e,titleBasedPath:downloadFollowsHeading(o,g,Ln)})})}for(const o of await We.notes.toArray())'],
    ['r&&await We.notes.update(n.id,{etag:e,account:t,', 'r?.path===n.path&&await We.notes.update(n.id,{etag:e,account:t,'],
    ['u&&(l.body=u.body,await We.notes.add(l)', 'u?.path===n.path&&(l.body=u.body,await We.notes.add(l)'],
    ['!o.dirty&&!o.deleted&&o.etag&&!l.has(o.path)', '!o.dirty&&!o.deleted&&!o.titleMove&&o.etag&&!l.has(o.path)'],
    ['dirty:!0,deleted:!1,updated:Date.now(),rev:1,account:e};', 'dirty:!0,deleted:!1,updated:Date.now(),rev:1,account:e,titleBasedPath:!1,titleMove:void 0};'],
    ['lt&&await We.notes.update(ge,{body:Z,', 'lt&&await We.notes.update(ge,{body:Z,titleBasedPath:followsHeading(lt),'],
    ['y&&Q(y.body)', 'y&&Q(editableNoteBody(y))'],
    ['g(Z.id),Q(Z.body)', 'g(Z.id),Q(editableNoteBody(Z))'],
    ['Mt&&!zt.current&&Q(Mt.body)', 'Mt&&!zt.current&&Q(editableNoteBody(Mt))'],
    ['ko(Z.body).localeCompare(ko(ge.body))', 'ko(editableNoteBody(Z)).localeCompare(ko(editableNoteBody(ge)))'],
    ['label:ko(Z.body)', 'label:ko(editableNoteBody(Z))'],
    ['children:ko(Z.body)', 'children:ko(editableNoteBody(Z))'],
    ['children:NP(Z.body)||', 'children:NP(editableNoteBody(Z))||'],
    ['path:Z,etag:void 0,dirty:!0,deleted:!1,rev:1};', 'path:Z,etag:void 0,dirty:!0,deleted:!1,rev:1,titleBasedPath:!1,titleMove:void 0};'],
    ['className:"document-area mode-"+se,onDragOver:', 'className:"document-area mode-"+se,"data-untitled-placeholder":followsHeading(y)&&!S.trim()||void 0,onDragOver:'],
    ['M.jsx(dq,{id:y.id,value:S,path:y.path,onChange:tr,', 'M.jsx(dq,{id:y.id,value:S,path:y.path,untitled:followsHeading(y),onChange:tr,'],
    ['function eq({id:n,value:e,onChange:t,handle:r,source:i})', 'function eq({id:n,value:e,onChange:t,handle:r,source:i,untitled:hasUntitledPlaceholder})'],
    ['doc:e,extensions:[Oj(),ym.of', 'doc:e,extensions:[...(hasUntitledPlaceholder?[rn.transactionFilter.of(startMarkdownHeading)]:[]),Oj(),ym.of'],
    ['gR("Let a thought take shape…")', 'gR(hasUntitledPlaceholder?"Untitled note":"Let a thought take shape…")'],
    ['source:se==="split"}),', 'source:se==="split",untitled:followsHeading(y)}),'],
  ];
  if (!headingSyncClient || !patches.every(([before]) => source.includes(before))) return source;
  return starterHeadingClient + '\n' + patches.reduce((result, [before, after]) => result.replace(before, () => after), source);
}

function patchRichStarterHeading(source) {
  const signature = 'function yM({id:t,value:e,path:n,onChange:r,handle:s,onAttach:i,onPhoto:o,onFiles:l,onTagClick:a}){';
  const patches = [
    [signature, starterHeadingClient + '\n' + signature.replace('onTagClick:a}', 'onTagClick:a,untitled:initialTitleHeading}')],
    ['content:Ji(e).body,contentType:"markdown"', 'content:starterHeadingContent(Ji(e).body,initialTitleHeading),contentType:"markdown"'],
    ['editorProps:{attributes:{class:"prose rich-content"', 'editorProps:{handleKeyDown:(view,event)=>exitEmptyStarterHeading(view,event,initialTitleHeading),attributes:{class:"prose rich-content"'],
    ['const D=f.current+A.getMarkdown();h.current=D,c.current(D)', 'const D=f.current+starterHeadingMarkdown(A,initialTitleHeading);D!==h.current&&(h.current=D,c.current(D))'],
    ['x.commands.setContent(D,{contentType:"markdown",emitUpdate:!1})', 'x.commands.setContent(starterHeadingContent(D,initialTitleHeading),{contentType:"markdown",emitUpdate:!1})'],
  ];
  if (!starterHeadingClient || !patches.every(([before]) => source.includes(before))) return source;
  return patches.reduce((result, [before, after]) => result.replace(before, () => after), source);
}

const notesEditMenuStyles = `
.note-context-menu.notes-edit-menu {
  width: 248px;
  max-height: min(480px, calc(100dvh - 16px));
  overscroll-behavior: contain;
}
.notes-edit-menu button { justify-content: space-between; min-height: 30px; padding: 6px 10px }
.notes-edit-menu .notes-edit-submenu-arrow { margin-inline-start: auto; opacity: .65 }
.notes-edit-menu-status {
  position: fixed;
  z-index: 81;
  inset-inline-start: 50%;
  bottom: max(90px, env(safe-area-inset-bottom));
  transform: translateX(-50%);
  width: max-content;
  max-width: calc(100vw - 24px);
  padding: 9px 13px;
  border: 1px solid var(--line);
  border-radius: 10px;
  color: var(--ink);
  background: var(--bg);
  box-shadow: var(--shadow);
  font-size: 13px;
}
.notes-default-date-setting { display: grid; gap: 8px; width: min(100%, 310px); color: var(--ink) }
.notes-default-date-setting select {
  width: 100%;
  min-height: 44px;
  padding: 8px 12px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--bg);
  color: var(--ink);
  font: inherit;
}
.notes-default-date-setting select:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px }
`;

function notesEditMenuItem(label, run, enabled = true) {
  return { label, run, enabled };
}

function notesDateMenuItems(insertDate) {
  return [
    notesEditMenuItem('Insert date', () => insertDate(defaultNoteDateFormat())),
    { label: 'Date formats', submenu: () => {
      const items = noteDateFormats(new Date()).map((example, index) =>
        notesEditMenuItem(example, () => insertDate(index)));
      return [items.slice(0, 4), items.slice(4)];
    } }
  ];
}

function bindNotesEditMenu(owner, { prepare, focus, actions, spellingTarget, allowSpelling = true }) {
  const spelling = spellingLookup();
  // Update the active contenteditable in place to keep selection and undo history.
  function refreshSpelling() {
    owner.spellcheck = allowSpelling && notesSpellCheckEnabled();
    if (!owner.spellcheck) spelling.stop();
  }
  refreshSpelling();
  const unsubscribe = subscribeNotesSpelling(refreshSpelling);
  let panel, notice, noticeTimer;
  const viewport = window.visualViewport;
  function close() {
    if (!panel) return;
    panel.remove();
    panel = undefined;
    document.removeEventListener('pointerdown', outside, true);
    document.removeEventListener('contextmenu', outside, true);
    document.removeEventListener('scroll', outside, true);
    window.removeEventListener('resize', close);
    viewport?.removeEventListener('resize', close);
    viewport?.removeEventListener('scroll', close);
  }
  function outside(event) {
    if (!panel?.contains(event.target)) close();
  }
  function clearNotice() {
    clearTimeout(noticeTimer);
    notice?.remove();
    notice = undefined;
  }
  function announce(message) {
    clearNotice();
    if (!owner.isConnected) return;
    notice = document.createElement('div');
    notice.className = 'notes-edit-menu-status';
    notice.setAttribute('role', 'status');
    document.body.append(notice);
    notice.textContent = message;
    noticeTimer = setTimeout(clearNotice, 4500);
  }
  function open(event, keyboard = false) {
    if (event.defaultPrevented || event.target.closest?.('input, textarea, select')) return;
    // Leave the native correction menu available without moving the selection.
    if (!keyboard && owner.spellcheck && (event.altKey || event.pointerType === 'touch')) return;
    const target = prepare(event, keyboard);
    if (!target) return;
    event.preventDefault();
    event.stopPropagation();
    close();
    clearNotice();
    panel = document.createElement('div');
    panel.className = 'note-context-menu notes-edit-menu';
    panel.setAttribute('role', 'menu');
    const { x, y, context } = target;
    const rootLabel = context === 'image' ? 'Image actions' : context === 'table' ? 'Table and editing actions' : 'Editing actions';
    const root = actions(context, announce);
    const currentPanel = panel;
    const word = owner.spellcheck && context !== 'image' && spellingTarget(target.position);
    let inSubmenu = false;
    const available = () => [...panel.querySelectorAll('button:not(:disabled)')];
    function position() {
      const width = viewport?.width ?? window.innerWidth;
      const height = viewport?.height ?? window.innerHeight;
      const left = (viewport?.offsetLeft ?? 0) + 8;
      const top = (viewport?.offsetTop ?? 0) + 8;
      panel.style.maxHeight = Math.max(0, Math.min(480, height - 16)) + 'px';
      panel.style.maxWidth = Math.max(0, width - 16) + 'px';
      const bounds = panel.getBoundingClientRect();
      panel.style.left = Math.max(left, Math.min(x, left + width - 16 - bounds.width)) + 'px';
      panel.style.top = Math.max(top, Math.min(y, top + height - 16 - bounds.height)) + 'px';
    }
    function render(groups, label = rootLabel) {
      inSubmenu = label !== rootLabel;
      panel.setAttribute('aria-label', label);
      panel.replaceChildren();
      groups.filter(group => group.length).forEach((group, index) => {
        if (index) {
          const separator = document.createElement('div');
          separator.className = 'note-context-separator';
          separator.setAttribute('role', 'separator');
          panel.append(separator);
        }
        for (const item of group) {
          const button = document.createElement('button');
          button.type = 'button';
          button.tabIndex = -1;
          button.disabled = item.enabled === false;
          button.setAttribute('role', item.checked === undefined ? 'menuitem' : 'menuitemcheckbox');
          if (item.checked !== undefined) button.setAttribute('aria-checked', String(item.checked));
          button.textContent = item.label;
          if (item.correction) {
            button.dataset.spelling = '';
            button.style.color = 'var(--accent)';
            button.style.fontWeight = '600';
            button.setAttribute('aria-label', 'Replace ' + word.word + ' with ' + item.label);
          }
          if (item.submenu || item.back || item.checked) {
            const mark = document.createElement('span');
            mark.className = 'notes-edit-submenu-arrow';
            mark.setAttribute('aria-hidden', 'true');
            mark.textContent = item.submenu ? '›' : item.back ? '‹' : '✓';
            button.append(mark);
          }
          if (item.submenu) button.dataset.submenu = '';
          button.addEventListener('click', () => {
            if (item.submenu) {
              render([[{ label: 'Back', back: true }], ...item.submenu()], item.label);
              available()[1]?.focus({ preventScroll: true });
              return;
            }
            if (item.back) { back(); return; }
            close();
            focus();
            item.run();
          });
          panel.append(button);
        }
      });
      position();
      panel.scrollTop = 0;
    }
    function back() {
      render(root);
      panel.querySelector('[data-submenu]')?.focus();
    }
    panel.addEventListener('contextmenu', event => event.preventDefault());
    panel.addEventListener('keydown', event => {
      if (event.key === 'Escape' || event.key === 'Tab') {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          if (inSubmenu) { back(); return; }
        }
        close();
        focus();
        return;
      }
      if (event.key === 'ArrowLeft' && inSubmenu) {
        event.preventDefault();
        back();
        return;
      }
      if (event.key === 'ArrowRight' && event.target.matches('[data-submenu]')) {
        event.preventDefault();
        event.target.click();
        return;
      }
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const items = available();
      const current = items.indexOf(document.activeElement);
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 :
        (current + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      items[next]?.focus();
    });
    document.body.append(panel);
    render(root);
    available()[0]?.focus({ preventScroll: true });
    if (word) spelling.lookup(word.word, choices => {
      if (!choices.length || panel !== currentPanel || !owner.spellcheck) return;
      root.unshift(choices.map(label => ({
        label, correction: true, run: () => { if (owner.spellcheck) word.replace(label); }
      })));
      if (inSubmenu) return;
      const index = available().indexOf(document.activeElement);
      render(root);
      available()[index > 0 ? index + choices.length : 0]?.focus({preventScroll: true});
    });
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('contextmenu', outside, true);
    document.addEventListener('scroll', outside, true);
    window.addEventListener('resize', close);
    viewport?.addEventListener('resize', close);
    viewport?.addEventListener('scroll', close);
  }
  function keydown(event) {
    if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) open(event, true);
  }
  owner.addEventListener('contextmenu', open);
  owner.addEventListener('keydown', keydown, true);
  return { close, destroy() {
    close();
    clearNotice();
    unsubscribe();
    spelling.stop();
    owner.removeEventListener('contextmenu', open);
    owner.removeEventListener('keydown', keydown, true);
  } };
}

function notesClipboardMenuItems({ selected, owner, snapshot, announce }) {
  const item = notesEditMenuItem;
  const onMac = /Mac|iPhone|iPad/.test(navigator.platform);
  const paste = async () => {
    const unchanged = snapshot();
    try {
      const clipboard = navigator.clipboard;
      if (!clipboard) throw new Error('Clipboard unavailable');
      const data = new DataTransfer();
      if (typeof clipboard.read === 'function') {
        const [entry] = await clipboard.read();
        for (const mime of ['text/html', 'text/plain']) {
          if (entry?.types.includes(mime)) data.setData(mime, await (await entry.getType(mime)).text());
        }
        const image = entry?.types.find(type => type.startsWith('image/'));
        if (image && !data.types.length)
          data.items.add(new File([await entry.getType(image)], 'clipboard.' + image.slice(6), { type: image }));
      } else {
        data.setData('text/plain', await clipboard.readText());
      }
      if (owner.isConnected && document.activeElement === owner && unchanged() && data.types.length)
        owner.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: data }));
    } catch {
      announce('Press ' + (onMac ? '⌘V' : 'Ctrl+V') + ' to paste from the clipboard.');
    }
  };
  const clipboardCommand = (command, key) => () => {
    if (!document.execCommand(command))
      announce('Press ' + (onMac ? '⌘' : 'Ctrl+') + key + ' to ' + command + '.');
  };
  return [
    item('Cut', clipboardCommand('cut', 'X'), selected),
    item('Copy', clipboardCommand('copy', 'C'), selected),
    item('Paste', paste)
  ];
}

function bindRichNotesEditMenu(editor, openLink, openEquation) {
  const view = editor.view;
  const owner = view.dom;
  const focus = () => view.focus();
  function prepare(event, keyboard) {
    if (!editor.isEditable) return;
    const { selection, doc } = view.state;
    if (keyboard) {
      const bounds = view.coordsAtPos(selection.from);
      return { x: bounds.left, y: bounds.bottom, position: selection.from, context: selection.node?.type.name === 'image' ? 'image' :
        editor.isActive('table') ? 'table' : 'text' };
    }
    const x = event.clientX, y = event.clientY;
    const image = event.target.closest('.resizable-image');
    if (image) {
      const position = view.posAtDOM(image, 0);
      if (doc.nodeAt(position)?.type.name === 'image') {
        editor.commands.setNodeSelection(position);
        return { x, y, context: 'image' };
      }
    }
    const cell = event.target.closest('td, th') ?? event.target.closest('tr')?.cells[0] ??
      event.target.closest('table')?.rows[0]?.cells[0];
    const hit = view.posAtCoords({ left: x, top: y });
    if (cell) {
      const start = view.posAtDOM(cell, 0);
      const size = doc.resolve(start).parent.content.size;
      const inside = hit && hit.pos >= start && hit.pos <= start + size;
      const selectedCells = selection.ranges.some(range => range.$from.pos === start);
      if (!selectedCells && (!inside || selection.empty || hit.pos < selection.from || hit.pos > selection.to))
        view.dispatch(view.state.tr.setSelection(O.near(doc.resolve(inside ? hit.pos : start))));
    } else if (hit && (selection.empty || selection.node || hit.pos < selection.from || hit.pos > selection.to || editor.isActive('table'))) {
      view.dispatch(view.state.tr.setSelection(O.near(doc.resolve(hit.pos))));
    }
    return { x, y, position: hit?.pos, context: cell ? 'table' : 'text' };
  }
  function actions(context, announce) {
    const item = notesEditMenuItem;
    const command = (label, name) => item(label, () => editor.commands[name](), editor.can()[name]());
    const history = [command('Undo', 'undo'), command('Redo', 'redo')];
    const clipboard = notesClipboardMenuItems({ selected: !view.state.selection.empty, owner, announce,
      snapshot: () => {
        const { doc, selection } = view.state;
        return () => view.state.doc === doc && view.state.selection.eq(selection);
      }
    });
    if (context === 'image') {
      const { node, from } = view.state.selection;
      const updateSize = width => {
        if (view.state.doc.nodeAt(from) !== node) return;
        view.dispatch(view.state.tr.setNodeMarkup(from, undefined, { ...node.attrs, width, height: null }));
      };
      return [[
        item('Resize image…', () => {
          const element = view.nodeDOM(from);
          const max = Math.max(64, Math.min(4096, owner.clientWidth || 760));
          const width = Math.min(max, Math.max(64, node.attrs.width || Math.round(element?.getBoundingClientRect().width ?? 0)));
          const answer = window.prompt('Image width in pixels (64–' + max + ')', String(width));
          if (answer === null) return;
          const value = Number(answer.trim());
          if (!Number.isInteger(value) || value < 64 || value > max) {
            announce('Enter a whole number from 64 to ' + max + ' for the image width.');
            return;
          }
          updateSize(value);
        }),
        item('Reset image size', () => updateSize(null), !!(node.attrs.width || node.attrs.height)),
        command('Remove image', 'deleteSelection')
      ], clipboard.slice(0, 2), history];
    }
    const insertDate = index => editor.commands.insertContent(noteDateFormats(new Date())[index]);
    const insert = [...notesDateMenuItems(insertDate), item('Insert equation…', openEquation), item('Insert or edit link…', openLink)];
    const formatting = [
      ['Bold', 'toggleBold', 'bold'], ['Italic', 'toggleItalic', 'italic'], ['Underline', 'toggleUnderline', 'underline']
    ].map(([label, name, mark]) => ({ ...command(label, name), checked: editor.isActive(mark) }));
    if (context === 'table') {
      return [[command('Insert row above', 'addRowBefore'), command('Insert row below', 'addRowAfter'),
        command('Insert column to the left', 'addColumnBefore'), command('Insert column to the right', 'addColumnAfter')],
        [command('Delete row', 'deleteRow'), command('Delete column', 'deleteColumn'), command('Delete table', 'deleteTable')],
        insert, clipboard, formatting, history];
    }
    insert.push(item('Insert table', () => editor.commands.insertTable({ rows: 3, cols: 3, withHeaderRow: true })));
    return [insert, clipboard, formatting, history];
  }
  const binding = bindNotesEditMenu(owner, { prepare, focus, actions,
    spellingTarget: position => richSpellingTarget(editor, position) });
  editor.on('update', binding.close);
  return () => { editor.off('update', binding.close); binding.destroy(); };
}

function bindSourceNotesEditMenu(view, undo, redo) {
  const owner = view.contentDOM;
  const focus = () => view.focus();
  function prepare(event, keyboard) {
    const { main } = view.state.selection;
    if (keyboard) {
      const bounds = view.coordsAtPos(main.head) ?? owner.getBoundingClientRect();
      return { x: bounds.left, y: bounds.bottom, position: main.head };
    }
    const position = view.posAtCoords({ x: event.clientX, y: event.clientY });
    if (position !== null && (main.empty || position < main.from || position > main.to))
      view.dispatch({ selection: { anchor: position } });
    return { x: event.clientX, y: event.clientY, position };
  }
  function actions(context, announce) {
    const item = notesEditMenuItem;
    const selection = view.state.selection.main;
    const selected = view.state.sliceDoc(selection.from, selection.to);
    const replace = text => view.dispatch({ ...view.state.replaceSelection(text), scrollIntoView: true });
    return [[
      ...notesDateMenuItems(index => replace(noteDateFormats(new Date())[index])),
      item('Insert equation…', () => {
        const latex = window.prompt('LaTeX expression', selected);
        if (latex?.trim()) replace('$' + latex.trim().replace(/\s*\r?\n\s*/g, ' ') + '$');
      })
    ], notesClipboardMenuItems({ selected: !selection.empty, owner, announce, snapshot: () => {
      const state = view.state;
      return () => view.state.doc === state.doc && view.state.selection.eq(state.selection);
    } }), [
      item('Bold', () => replace('**' + selected + '**'), !!selected),
      item('Italic', () => replace('*' + selected + '*'), !!selected)
    ], [item('Undo', () => undo(view)), item('Redo', () => redo(view))]];
  }
  // CodeMirror starts with spelling disabled for the lightweight large-note editor.
  return bindNotesEditMenu(owner, { prepare, focus, actions, allowSpelling: owner.spellcheck,
    spellingTarget: position => markdownSpellingTarget(view, position) });
}

function sharedNotesEditMenuClient() {
  return [
    noteDateFormats, noteDateFormatChoices, defaultNoteDateFormat, notesEditMenuItem, notesDateMenuItems,
    spellingRange, spellingLookup, richSpellingTarget, markdownSpellingTarget,
    notesSpellCheckEnabled, subscribeNotesSpelling, bindNotesEditMenu, notesClipboardMenuItems
  ].map(fn => fn.toString()).join('\n');
}

function patchNotesEditMenuMain(source) {
  const setup = 'return u.current=f,r.current={focus:()=>f.focus()';
  const cleanup = '()=>{f.destroy(),r.current=null}';
  if (![setup, cleanup].every(marker => source.includes(marker))) return source;
  return sharedNotesEditMenuClient() + '\n' + bindSourceNotesEditMenu.toString() + '\n' + source
    .replace(setup, 'const notesEditMenu=bindSourceNotesEditMenu(f,mk,A3);' + setup)
    .replace(cleanup, '()=>{notesEditMenu.destroy();f.destroy(),r.current=null}');
}

function patchNotesEditMenuRich(source) {
  const editorReady = ',!x)return M.jsx("p",{className:"rich-loading"';
  if (!source.includes(editorReady)) return source;
  return sharedNotesEditMenuClient() + '\n' + bindRichNotesEditMenu.toString() + '\n' + source.replace(editorReady,
    ',H.useEffect(()=>x&&!x.isDestroyed?bindRichNotesEditMenu(x,te,Te):undefined,[x])' + editorReady);
}

async function notesAsset(req, env, path) {
  const icon = await serveAppIcon(req, env.ASSETS, path);
  if (icon) return icon;

  if(path==='/clipper/save-to-gregle-notes.shortcut')return new Response(req.method==='HEAD'?null:Uint8Array.from(atob(iosShortcut),c=>c.charCodeAt(0)),{headers:{'Content-Type':'application/x-apple-shortcut','Content-Disposition':'attachment; filename="Save to Gregle Notes.shortcut"','Cache-Control':'no-cache'}});
  if(path==='/clipper/chromium.zip')return new Response(req.method==='HEAD'?null:Uint8Array.from(atob(extensionZip),c=>c.charCodeAt(0)),{headers:{'Content-Type':'application/zip','Content-Disposition':'attachment; filename=gregle-notes-web-clipper.zip','Cache-Control':'no-cache'}});
  if(path==='/clipper/install')return new Response(req.method==='HEAD'?null:installHTML,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache'}});
  if(path==='/clipper/licenses.txt')return new Response(req.method==='HEAD'?null:licenses,{headers:{'Content-Type':'text/plain; charset=utf-8'}});

  if (path === '/spelling-en-gb.js') return new Response(req.method === 'HEAD' ? null : spellingClient, {headers: {
    'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-cache'
  }});
  if (path === '/vault.js') return new Response(req.method === 'HEAD' ? null : vaultClient, {headers: {
    'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-cache'
  }});
  if (path === textBundleClientPath) return new Response(req.method === 'HEAD' ? null : textBundleClient, {headers: {
    'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-cache'
  }});

  if(path==='/clipper/client.js')return new Response(req.method==='HEAD'?null:clipperClient,{headers:{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-cache'}});

  if ((req.method !== 'GET' && req.method !== 'HEAD') ||
      !updatedAssets.has(path)) {
    return env.ASSETS.fetch(req);
  }

  const assetRequest = new Request(req.url, { headers: { Accept: '*/*' } });
  const asset = await env.ASSETS.fetch(assetRequest);
  if (asset.status !== 200) return asset;

  const source = await asset.text();
  let updated;
  switch (path) {
    case notesBundlePath:
      updated = patchNotesEditMenuMain(patchInlineFormatting(patchTaskCompletionMain(patchPullSync(patchBidirectionalSync(patchHeadingFilenames(source
        .replace('["lineHeight","Line height",1.2,', '["lineHeight","Line height",' + minimumLineHeight + ',')
        .replace(previewSource, previewSource + normalisePreview)
        .replace(sidebarSettingsAvatar, '')))))));
      updated = patchTextBundle(patchAppIconBundle(patchWebClipper(patchNotesTagIcons(updated))));
      updated = patchFolderIcons(patchLibraryViews(themePicker(patchNotePerformance(updated))));
      // The vault uses the first Editing control as its insertion point.
      updated = patchVault(updated).replace('M.jsx(NotesDateFormatSetting,{}),',
        'M.jsx(NotesSpellCheckSetting,{}),M.jsx(NotesDateFormatSetting,{}),');
      break;
    case richEditorPath:
      updated = patchNotesEditMenuRich(patchTaskCompletionRich(patchDateTool(patchRichStarterHeading(updateFormattingEditor(source)))));
      break;
    case '/themes.js':
      updated = extendThemes(source);
      break;
    case typographyPath:
      updated = source.replace('lineHeight: [1.2, 2.4]', 'lineHeight: [' + minimumLineHeight + ', 2.4]');
      break;
    case notesStylesPath:
      updated = source + '\n' + formattingStyles + '\n' + untitledPlaceholderStyles + '\n' +
        pullSyncStyles + '\n' + dateFormatStyles + '\n' + taskCompletionStyles + '\n' + notesEditMenuStyles +
        '\n.typography-preview .prose p { font-size: inherit; line-height: inherit; margin-block: var(--notes-spacing); }' + appIconStyles + tagIconStyles + themeStyles + libraryViewStyles + folderIconStyles;
      break;
    default:
      updated = patchAppIconPrecache(
        patchClipperPrecache(patchTagIconPrecache(updateOfflineFormatting(source), notesBundlePath, notesStylesPath)), notesBundlePath, notesStylesPath
      );
      updated = patchTextBundlePrecache(updated, notesBundlePath);
      const vaultMarker = '{url:"' + notesBundlePath.slice(1) + '",revision:"';
      updated = updated.replace(vaultMarker, '{url:"spelling-en-gb.js",revision:"' + spellingRevision + '"},' + vaultMarker);
      updated = updated.replace(vaultMarker, '{url:"vault.js",revision:"vault-v2"},' + vaultMarker + 'vault-v2-');
      for (const asset of ['themes.js',notesBundlePath.slice(1),notesStylesPath.slice(1)]) {
        const marker = '{url:' + JSON.stringify(asset) + ',revision:"';
        updated = updated.replace(marker, marker + 'palettes-v1-');
      }
  }
  const headers = new Headers(asset.headers);
  headers.delete('Content-Length');
  headers.delete('Content-Encoding');
  headers.delete('ETag');
  headers.delete('Last-Modified');
  headers.set('Cache-Control', 'no-cache');
  return new Response(req.method === 'HEAD' ? null : updated, { headers });
}

export default {
  async fetch(req, env) {
    const { pathname } = new URL(req.url);
    let response;
    try {
      response = pathname.startsWith('/api/') ? await api(req, env) : await notesAsset(req, env, pathname);
    } catch (error) {
      console.error(JSON.stringify({ event: 'request_failed', kind: error?.name || 'Error' }));
      response = json({ error: 'Could not reach Nextcloud. Your local notes are safe; please try again.' }, 502);
    }

    const headers = new Headers(response.headers);
    for (const [name, value] of Object.entries(security)) headers.set(name, value);
    const editorPage = (pathname === '/' || pathname === '/index.html' || appIconPage(pathname)) &&
      (req.method === 'GET' || req.method === 'HEAD') && response.ok &&
      /^text\/html\b/i.test(headers.get('Content-Type') || '');
    if (editorPage) {
      headers.delete('X-Frame-Options');
      headers.set('Content-Security-Policy', security['Content-Security-Policy']
        .replace("frame-ancestors 'none'", 'frame-ancestors ' + ORIGIN));
    }
    if (editorPage || pathname === '/sw.js') headers.set('Cache-Control', 'no-cache');
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  }
};
