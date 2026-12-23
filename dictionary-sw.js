const VERSION='gregle-reader-10'
const files=['/','/dictionary.webmanifest?v=reading4','/assets/preferences.js?v=20261113-shared-device1','/assets/site-menu.css?v=20261117-app-theme2','/assets/dictionary.css?v=reading10','/assets/site-menu.js?v=20261117-app-theme2','/assets/dictionary.js?v=reading10','/assets/reader/fflate.js','/assets/reader/papa.js','/assets/reader/storage.js?v=reading7','/assets/reader/art.js','/assets/reader/import.js?v=reading7','/assets/reader/grain.svg','/assets/lexicon/catalog.json?v=reading7','/assets/lexicon/starter0.bin','/assets/lexicon/starter1.bin','/assets/lexicon/starter2.bin','/assets/dictionary-app/icon-192.png?v=20261015-dictionary','/assets/dictionary-app/icon-512.png?v=20261015-dictionary','/assets/dictionary-app/apple-touch-icon.png?v=20261015-dictionary']
const iconRoot='/assets/dictionary-app/'
files.push('/assets/reader/icons.js?v=reading8')
for(const name of ['favicon.ico','favicon-32.png','icon.svg'])files.push(iconRoot+name+'?v=20261015-dictionary')
for(const theme of ['clarendon','reading','burgundy','midnight']){
 for(const name of ['app.webmanifest','apple-touch-icon.png','icon-192.png','icon-512.png','maskable-512.png','favicon.ico','favicon-16.png','favicon-32.png','icon.svg']){
  files.push(iconRoot+theme+'/'+name)
 }
}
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
