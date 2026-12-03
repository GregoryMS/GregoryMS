const preferenceKey='clipPreferences';
const fields={mode:document.querySelector('#mode'),images:document.querySelector('#images'),tags:document.querySelector('#tags')};
const status=document.querySelector('#status'),button=document.querySelector('#clip');
function preferences(){return {mode:fields.mode.value,images:fields.images.checked,tags:fields.tags.value.slice(0,500)};}
async function remember(){await chrome.storage.local.set({[preferenceKey]:preferences()});}
const ready=chrome.storage.local.get(preferenceKey).then(saved=>{
  const value=saved[preferenceKey];
  if(value){
    if(['article','full','selection','link'].includes(value.mode))fields.mode.value=value.mode;
    fields.images.checked=value.images===true;
    if(typeof value.tags==='string')fields.tags.value=value.tags.slice(0,500);
  }
  button.disabled=false;
}).catch(error=>{status.textContent='Could not load saved choices. '+error.message;button.disabled=false;});
for(const field of Object.values(fields))field.addEventListener('change',()=>{void remember().catch(error=>{status.textContent='Could not remember these choices. '+error.message;});});
document.querySelector('#clip').onclick=async()=>{
  button.disabled=true;
  try {
    await ready;
    await remember();
    const selected=preferences(),mode=selected.mode;
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
    const [{result}]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:mode=>{
      if(location.protocol!=='https:')throw new Error('Choose an HTTPS webpage.');
      if(location.hostname==='notes.gregle.uk')throw new Error('Open the webpage you want to clip first.');
      const text=window.getSelection()?.toString()||'';
      if(mode==='selection'&&!text.trim())throw new Error('Select some text on the webpage first.');
      let html='';
      if(!['link','selection'].includes(mode)){
        const doc=document.documentElement.cloneNode(true);
        doc.querySelectorAll('script,style,iframe,object,embed,form,input,button,textarea,select,link,base,template').forEach(el=>el.remove());
        html=doc.outerHTML;
        if(new TextEncoder().encode(html).length>1024*1024)throw new Error('This page is too large. Clip selected text or a link.');
      }
      return {url:location.href,title:document.title.slice(0,500),text:mode==='selection'?text.slice(0,32768):'',html,mode};
    },args:[mode]});
    if(!result)throw new Error('This browser page cannot be clipped.');
    const response=await chrome.runtime.sendMessage({type:'open-clip',clip:{...result,...selected,autoSave:true}});
    if(response?.error)throw new Error(response.error);
    window.close();
  }catch(error){status.textContent=error.message;button.disabled=false;}
};
