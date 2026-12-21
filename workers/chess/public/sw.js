const cacheName='gregle-chess-VERSION'
const root=self.registration.scope
const shell=FILES.map(f=>new URL(f,root).href)
const engine=new URL('sf17.1.wasm',root).href
self.addEventListener('install',e=>e.waitUntil((async()=>{
  const cache=await caches.open(cacheName)
  await cache.addAll(shell)
  const wasm=await caches.match(engine)
  if(wasm)await cache.put(engine,wasm)
  await self.skipWaiting()
})()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const k of await caches.keys())if(k.startsWith('gregle-chess-')&&k!==cacheName)await caches.delete(k)
  await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return
  const url=new URL(e.request.url)
  if(url.origin!==location.origin||!url.href.startsWith(root))return
  if(e.request.mode==='navigate'&&url.pathname===new URL(root).pathname)url.pathname+='index.html'
  url.search=''
  if(!shell.includes(url.href)&&url.href!==engine)return
  e.respondWith((async()=>{
    const cache=await caches.open(cacheName)
    const hit=await cache.match(url.href)
    if(hit)return hit
    const res=await fetch(e.request)
    if(res.status===200)try{await cache.put(url.href,res.clone())}catch{}
    return res
  })())
})
