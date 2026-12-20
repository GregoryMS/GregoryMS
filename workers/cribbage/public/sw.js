const cacheName='crib-BUILD_VERSION'
self.addEventListener('install',e=>e.waitUntil((async()=>{
  const cache=await caches.open(cacheName)
  await cache.addAll(['./','./app.webmanifest','./icon.svg','./apple.png','./192.png','./512.png','./fan.svg','./grain.svg'].map(u=>new Request(u,{cache:'reload'})))
  await self.skipWaiting()
})()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const k of await caches.keys()) if(k.startsWith('crib-')&&k!==cacheName) await caches.delete(k)
  await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
  if(e.request.method==='GET'&&e.request.url.startsWith(self.registration.scope))
    e.respondWith(caches.open(cacheName).then(async c=>{
      const hit=await c.match(e.request,{ignoreSearch:true})
      if(e.request.mode==='navigate'){
        try{
          const fresh=await fetch(e.request,{signal:AbortSignal.timeout(4000)})
          if(fresh.ok||!hit)return fresh
        }catch{}
      }
      return hit||fetch(e.request)
    }))
})
