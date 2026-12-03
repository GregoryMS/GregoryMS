import {convertClip} from './convert.mjs';
import {saveClip} from './save.mjs';
export function installGregleClipper(db) {
  if (window.gregleClipperInstalled) return;
  window.gregleClipperInstalled=true;
  const style=document.createElement('style');style.textContent=`
  .clip-auto-status{position:fixed;bottom:20px;left:50%;transform:translateX(-50%);z-index:1200;max-width:calc(100vw - 40px);padding:12px 16px;border:1px solid var(--line,#ccc);border-radius:10px;background:var(--paper,#fff);color:var(--ink,#222);box-shadow:0 4px 24px #0002;font:14px/1.5 system-ui}.clip-auto-status button{color:var(--accent,#aa4242);text-decoration:underline;background:none;border:0;padding:2px 5px}\n  .clip-dialog{color:var(--ink,#222);background:var(--paper,#fff);border:1px solid var(--line,#ccc);border-radius:14px;padding:24px;width:min(600px,calc(100vw - 32px));max-height:90dvh;overflow:auto;box-sizing:border-box}
  .clip-dialog::backdrop{background:#0006}.clip-dialog h2{margin:0 0 16px;font-size:21px}.clip-dialog form{display:grid;gap:12px}
  .clip-dialog [hidden]{display:none!important}.clip-dialog label{display:grid;gap:6px;font-size:14px}.clip-dialog input,.clip-dialog select,.clip-dialog textarea{width:100%;box-sizing:border-box;background:var(--subtle,#f6f6f6);color:inherit;border:1px solid var(--line,#ccc);border-radius:7px;padding:10px;font:inherit}
  .clip-dialog textarea{min-height:200px;resize:vertical;font:13px/1.5 monospace}.clip-dialog .clip-check{display:flex;align-items:center}.clip-check input{width:auto}.clip-actions{display:flex;gap:10px;flex-wrap:wrap}.clip-actions button{border-radius:8px;padding:10px 16px;background:var(--subtle,#eee);color:inherit}.clip-actions .clip-save{background:var(--accent,#aa4242);color:white}.clip-dialog button:disabled{opacity:.5}.clip-dialog :focus-visible{outline:2px solid var(--accent,#aa4242);outline-offset:2px}.clip-status{font-size:13px;line-height:1.5;white-space:pre-line;margin:0}
  `;document.head.append(style);
  let active,queuedNote;
  const inFlight=new Set();
  const readAccount=()=>localStorage.getItem('notes-account');
  function showNote(note){
    if(!window.gregleNoteOpenReady){queuedNote=note;return;}
    window.dispatchEvent(new CustomEvent('gregle-clip-saved',{detail:{id:note.id}}));
  }
  window.addEventListener('gregle-note-open-ready',()=>{if(queuedNote){showNote(queuedNote);queuedNote=undefined;}});
  function preferences(){try{return JSON.parse(localStorage.getItem('notes-clip-preferences'))||{};}catch{return {};}}
  function remember(fields){try{localStorage.setItem('notes-clip-preferences',JSON.stringify({mode:fields.mode.value,images:fields.images.checked,tags:fields.tags.value}));}catch{}}
  function boundedCapture(payload){return {url:typeof payload.url==='string'?payload.url.slice(0,4096):'',title:typeof payload.title==='string'?payload.title.slice(0,500):'',
    html:typeof payload.html==='string'?payload.html.slice(0,1024*1024):'',text:typeof payload.text==='string'?payload.text.slice(0,32768):''};}
  async function prepare(input,mode){
    if(!['link','selection'].includes(mode)&&!input.html){const fetched=await (await api(input.url,'page')).json();input={...input,html:fetched.html,url:fetched.url};}
    return convertClip(window,input,mode);
  }
  async function addDirectly(payload){
    if(!payload||!/^([\da-f]{8})(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(payload.requestId||''))return open(payload);
    if(inFlight.has(payload.requestId))return;
    inFlight.add(payload.requestId);
    const notice=document.createElement('div');notice.className='clip-auto-status';notice.setAttribute('role','status');notice.textContent='Adding webpage…';document.body.append(notice);
    try{
      const mode=['article','full','selection','link'].includes(payload.mode)?payload.mode:'article';
      const input={...boundedCapture(payload),images:payload.images===true,tags:typeof payload.tags==='string'?payload.tags.slice(0,500):'WebClippings'};
      const existing=await db.notes.get(payload.requestId);
      const result=existing?{note:existing,warnings:[]}:await (async()=>{const clip=await prepare(input,mode);return saveClip(db,clip,clip.markdown,api,readAccount,payload.requestId);})();
      showNote(result.note);notice.textContent='Added to Notes — saved on this device.'+(result.warnings.length?' '+result.warnings.join(' '):'');
      const dismiss=document.createElement('button');dismiss.type='button';dismiss.textContent='Dismiss';dismiss.onclick=()=>notice.remove();notice.append(' ',dismiss);
      window.setTimeout(()=>notice.remove(),result.warnings.length?15000:6000);
    }catch(error){notice.remove();open({...payload,autoSave:false,error:'Could not add automatically. '+error.message});}
    finally{inFlight.delete(payload.requestId);}
  }
  async function api(url,kind) {
    const r=await fetch('/api/import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url,kind}),signal:AbortSignal.timeout(20000)});
    if (!r.ok) {let message='Import unavailable ('+r.status+').';try{message=(await r.json()).error||message;}catch{} throw new Error(message);}
    return r;
  }
  function open(payload={}) {
    if (active?.open) {active.focus();return;}
    if (typeof payload!=='object'||!payload) payload={};
    const captured=boundedCapture(payload),defaults=preferences();
    const restore=document.activeElement;
    const dialog=document.createElement('dialog');dialog.className='clip-dialog';active=dialog;
    // Constant markup only. Shared content is assigned through value/textContent.
    dialog.innerHTML=`<h2>Add Webpage</h2><form><label>Webpage URL<input name="url" type="url" required placeholder="https://example.com/article"></label><label>Import format<select name="mode"><option value="article">Article</option><option value="full">Full page</option><option value="link">Title and link</option><option value="selection">Selected text</option></select></label><label class="clip-check"><input name="images" type="checkbox">Save images for offline reading (up to 6)</label><label>Tags<input name="tags" value="WebClippings" placeholder="WebClippings, Science"></label><p class="clip-status" role="status" aria-live="polite">Preview the content, then save it as an editable note.</p><label hidden class="clip-preview">Markdown preview — you can edit this<textarea name="preview" spellcheck="false"></textarea></label><div class="clip-actions"><button type="submit">Preview</button><button type="button" class="clip-save" disabled>Save note</button><button type="button" class="clip-close">Cancel</button></div></form>`;
    const form=dialog.querySelector('form'), fields=form.elements,status=dialog.querySelector('.clip-status'),save=dialog.querySelector('.clip-save');
    fields.url.value=captured.url;fields.mode.value=['article','full','link','selection'].includes(payload.mode)?payload.mode:captured.text?'selection':['article','full','link'].includes(defaults.mode)?defaults.mode:'article';
    fields.images.checked=typeof payload.images==='boolean'?payload.images:defaults.images===true;
    fields.tags.value=typeof payload.tags==='string'?payload.tags.slice(0,500):typeof defaults.tags==='string'?defaults.tags.slice(0,500):'WebClippings';
    if(payload.error)status.textContent=payload.error;
    fields.mode.querySelector('[value="selection"]').disabled=!captured.text;
    let clip,busy=false;
    const close=()=>{if(!busy)dialog.close();};
    dialog.querySelector('.clip-close').onclick=close;
    dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
    dialog.addEventListener('close',()=>{dialog.remove();if(active===dialog)active=null;restore?.focus();});
    const buttons=()=>{for (const el of form.querySelectorAll('input,select,button'))el.disabled=busy;save.disabled=busy||!clip;
      fields.mode.querySelector('[value="selection"]').disabled=!captured.text;};
    form.addEventListener('input',e=>{if(e.target!==fields.preview){clip=undefined;save.disabled=true;dialog.querySelector('.clip-preview').hidden=true;}});
    form.onsubmit=async e=>{
      e.preventDefault();if(busy)return;busy=true;clip=undefined;buttons();status.textContent='Preparing preview…';
      try {
        remember(fields);
        const input={...captured,url:fields.url.value.trim(),tags:fields.tags.value,images:fields.images.checked};
        if (input.url!==captured.url) {input.html='';input.title='';input.text='';}
        const mode=fields.mode.value;
        clip=await prepare(input,mode);fields.preview.value=clip.markdown;
        dialog.querySelector('.clip-preview').hidden=false;
        status.textContent=clip.images.length?`Ready. ${clip.images.length} image(s) will be downloaded when you save. Image markers in the preview become attachments.`:'Ready. No remote images will be embedded.';
      } catch(error){status.textContent=error.message;}finally{busy=false;buttons();}
    };
    save.onclick=async()=>{
      if(!clip||busy)return;busy=true;buttons();status.textContent='Saving on this device…';
      try {
        const {note,markdown,warnings}=await saveClip(db,clip,fields.preview.value,api,readAccount);
        showNote(note);
        clip=undefined;fields.preview.value=markdown;
        status.textContent='Saved on this device. Nextcloud will sync through your usual connection.'+(warnings.length?'\n'+warnings.join('\n'):'');
        dialog.querySelector('button[type="submit"]').hidden=true;dialog.querySelector('.clip-close').textContent='Done';
        // Keep explicit success visible; closing the dialog opens the imported note.
      }catch(error){status.textContent=error.message;}finally{busy=false;buttons();}
    };
    document.body.append(dialog);dialog.showModal();fields.url.focus();
  }
  window.addEventListener('gregle-open-clipper',()=>open());
  window.addEventListener('message',event=>{
    if(event.source===window&&event.origin===location.origin&&event.data?.type==='gregle-clipper-probe'){window.postMessage({type:'gregle-clipper-ready'},location.origin);return;}
    if(event.source===window&&event.origin===location.origin&&event.data?.type==='gregle-webclip-v1'){
      const payload=event.data.clip;
      if(payload?.autoSave===true)void addDirectly(payload);else open(payload);
    }
  });
  const fromHash=()=>{
    if(!location.hash.startsWith('#import?'))return;
    const p=new URLSearchParams(location.hash.slice(8));history.replaceState(null,'',location.pathname+location.search);
    open({url:p.get('url')||'',text:p.get('text')||'',title:p.get('title')||''});
  };
  window.addEventListener('hashchange',fromHash);fromHash();
  window.postMessage({type:'gregle-clipper-ready'},location.origin);
}
