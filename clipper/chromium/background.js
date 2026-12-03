importScripts('toolbar-icon.js');
const refreshIcon=()=>{void refreshNotebookToolbarIcon().catch(error=>console.error('Could not refresh the notebook icon:',error.message));};
chrome.runtime.onInstalled.addListener(refreshIcon);
chrome.runtime.onStartup.addListener(refreshIcon);
refreshIcon();
chrome.runtime.onMessage.addListener((message,sender,reply)=>{
  (async()=>{
    if(message.type==='open-clip'&&!sender.tab){
      const tab=await chrome.tabs.create({url:'about:blank'});
      await chrome.storage.session.set({['clip-'+tab.id]:{clip:{...message.clip,requestId:crypto.randomUUID()},expires:Date.now()+10*60*1000}});
      await chrome.tabs.update(tab.id,{url:'https://notes.gregle.uk/'});
      return {ok:true};
    }
    if(message.type==='get-clip'&&sender.tab&&sender.url==='https://notes.gregle.uk/'){
      const key='clip-'+sender.tab.id;const pending=(await chrome.storage.session.get(key))[key];
      await chrome.storage.session.remove(key);
      return pending?.expires>Date.now()?{clip:pending.clip}:{};
    }
    return {};
  })().then(reply,error=>reply({error:error.message}));
  return true;
});
chrome.tabs.onRemoved.addListener(id=>{void chrome.storage.session.remove('clip-'+id);});
