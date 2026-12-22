const prefix='gregle-cadet-',name=prefix+'2';
const files=['./','index.html','style.css','play.js','cadet.js','cadet.wasm','synth.js','music.mid','music2.mid','credits.txt','app.webmanifest','180.png','192.png','512.png'];
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(name);
 await cache.addAll(files.map(file=>new Request(file,{cache:'reload'})));
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith(prefix)&&k!==name)await caches.delete(k);
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const r=event.request;
 if(r.method!=='GET'||!r.url.startsWith(self.registration.scope))return;
 event.respondWith((async()=>{
  const cache=await caches.open(name);
  return await cache.match(r,{ignoreSearch:true})||fetch(r)
 })());
});
