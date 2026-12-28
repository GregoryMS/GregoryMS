const cache='kitchen-5';
const sharedAssets=/*MENU_FILES*/[];
self.oninstall=e=>e.waitUntil(caches.open(cache).then(c=>c.addAll(['/','/app.js','/style.css','/logo.woff','/app.webmanifest','/icon.svg','/icon.png','/icon-180.png','/icon-192.png','/icon-32.png','/food.webp', ...sharedAssets].map(path=>new Request(path,{cache:'reload'})))).then(()=>self.skipWaiting()));
self.onactivate=e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('kitchen-')&&k!==cache).map(k=>caches.delete(k)))).then(()=>clients.claim()));
self.onfetch=e=>{
 const u=new URL(e.request.url);
 if(e.request.method==='GET'&&u.origin===location.origin&&u.pathname!='/import')
 e.respondWith(caches.open(cache).then(async c=>await c.match(u.pathname)||fetch(e.request)))
}
