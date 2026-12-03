let delivered=false;
window.addEventListener('message',async event=>{
  if(event.source!==window||event.origin!==location.origin||event.data?.type!=='gregle-clipper-ready'||delivered)return;
  delivered=true;
  const result=await chrome.runtime.sendMessage({type:'get-clip'});
  if(result?.clip)window.postMessage({type:'gregle-webclip-v1',clip:result.clip},location.origin);
});
window.postMessage({type:'gregle-clipper-probe'},location.origin);
