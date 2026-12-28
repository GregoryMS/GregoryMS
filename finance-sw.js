// Only the Finance origin registers this worker. Keep other apps and third-party data out.
const VERSION='gregle-finance-shell-europe2';
const FILES=[
  '/', '/assets/preferences.js?v=20261113-shared-device1', '/assets/theme.js?v=20261113-shared-device1',
  '/assets/finance-core.js?v=20261227-europe2', '/assets/finance-rates.js?v=20261227-europe2',
  '/assets/finance.js?v=20261227-europe2', '/assets/finance.css?v=20261227-europe2',
  '/assets/finance-calculator.js?v=20261029-graphing-resize', '/assets/finance-world.svg',
  '/assets/site-menu.css?v=20261117-app-theme2', '/assets/site-menu.js?v=20261117-app-theme2',
  '/assets/installed-app.css?v=20261002-radio', '/assets/fonts/gregle-wordmark-300.woff',
  '/assets/finance-app/icon-192.png?v=20261002-radio', '/finance.webmanifest?v=20261002-radio'
];
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(VERSION);
  await cache.addAll(FILES.map(path=>new Request(new URL(path,self.location.origin),{cache:'reload'})));
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const key of await caches.keys()) {
    if(key.startsWith('gregle-finance-shell-') && key!==VERSION) await caches.delete(key);
  }
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const req=event.request,url=new URL(req.url);
  if(req.method!=='GET' || url.origin!==self.location.origin) return;
  const navigation=req.mode==='navigate' && ['/','/finance.html'].includes(url.pathname);
  const key=navigation?'/':url.pathname+url.search;
  if(!navigation && !FILES.includes(key)) return;
  event.respondWith((async()=>{
    const cache=await caches.open(VERSION);
    const saved=await cache.match(key);
    if(saved && !navigation) return saved;
    try {
      const response=await fetch(req);
      if(!response.ok && response.status>=500 && saved) return saved;
      if(response.ok && !response.redirected && (!navigation || !url.search)) {
        try { await cache.put(key,response.clone()); } catch {}
      }
      return response;
    } catch(error) {
      if(saved) return saved;
      throw error;
    }
  })());
});
