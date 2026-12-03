document.querySelector('#clip').onclick=async()=>{
  const status=document.querySelector('#status'),button=document.querySelector('#clip');button.disabled=true;
  try {
    const mode=document.querySelector('#mode').value;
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
    const response=await chrome.runtime.sendMessage({type:'open-clip',clip:result});
    if(response?.error)throw new Error(response.error);
    window.close();
  }catch(error){status.textContent=error.message;button.disabled=false;}
};
