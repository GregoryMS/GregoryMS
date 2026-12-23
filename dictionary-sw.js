const VERSION='gregle-reader-7'
const files=['/','/dictionary.webmanifest?v=reading4','/assets/preferences.js?v=20261113-shared-device1','/assets/site-menu.css?v=20261117-app-theme2','/assets/dictionary.css?v=reading6','/assets/site-menu.js?v=20261117-app-theme2','/assets/dictionary.js?v=reading7','/assets/reader/fflate.js','/assets/reader/papa.js','/assets/reader/storage.js?v=reading7','/assets/reader/art.js','/assets/reader/import.js?v=reading7','/assets/reader/grain.svg','/assets/lexicon/catalog.json?v=reading7','/assets/lexicon/starter0.bin','/assets/lexicon/starter1.bin','/assets/lexicon/starter2.bin','/assets/dictionary-app/icon-192.png?v=20261015-dictionary','/assets/dictionary-app/icon-512.png?v=20261015-dictionary','/assets/dictionary-app/apple-touch-icon.png?v=20261015-dictionary']
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const c=await caches.open(VERSION)
 await c.addAll(files.map(url=>new Request(url,{cache:'reload'})))
 await self.skipWaiting()
})()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('gregle-reader-')&&key!==VERSION)await caches.delete(key)
 await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
 const r=event.request,u=new URL(r.url)
 if(r.method!=='GET'||u.origin!==location.origin)return
 const path=u.pathname+u.search
 if(r.mode==='navigate'&&['/','/dictionary.html'].includes(u.pathname)){
  event.respondWith(caches.open(VERSION).then(c=>c.match('/')).then(hit=>hit||fetch(r)))
 }else if(files.includes(path))event.respondWith(caches.open(VERSION).then(c=>c.match(r)).then(hit=>hit||fetch(r)))
})
