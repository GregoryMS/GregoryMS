/* Imported by the shared Gregle worker. Downloaded regions live in IndexedDB. */
(() => {
  'use strict';
  importScripts('/assets/maps-offline-shell.js');
  const { version, assets } = self.GregleMapsShell;
  const prefix = 'gregle-maps-shell-';
  const name = prefix + version;
  const documentURL = '/maps.html';
  const dedicated = self.location.hostname === 'maps.gregle.uk';
  const allowed = new Set(assets.map(path => new URL(path, self.location.origin).href));
  const paths = new Map([...allowed].map(url => [new URL(url).pathname, url]));
  const offlineClients = new Set();

  function typeMatches(response, path, document = false) {
    const type = response.headers.get('content-type') || '';
    if (document) return type.includes('text/html');
    if (/\.m?js$/.test(path)) return /(?:java|ecma)script/.test(type);
    if (path.endsWith('.css')) return type.includes('text/css');
    return true;
  }

  async function shellReady(cache) {
    return !!await cache.match(documentURL) && (await cache.keys()).length >= assets.length + 1;
  }

  self.addEventListener('install', event => event.waitUntil((async () => {
    const cache = await caches.open(name);
    if (await shellReady(cache)) {
      if (dedicated) await self.skipWaiting();
      return;
    }
    try {
      const response = await fetch(dedicated ? '/' : documentURL, { cache: 'reload' });
      if (!response.ok || new URL(response.url).origin !== self.location.origin || !typeMatches(response, documentURL, true)) {
        throw Error('Maps shell is unavailable.');
      }
      const html = await response.clone().text();
      for (const [tag, ref] of html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="([^"]+)"[^>]*>/g)) {
        if (tag.startsWith('<link') && !/rel="(?:stylesheet|manifest|icon|apple-touch-icon)"/.test(tag)) continue;
        if (ref.startsWith('https://fonts.googleapis.com/')) continue;
        if (!allowed.has(new URL(ref, self.location.origin).href)) throw Error('Maps files are still updating.');
      }
      await cache.put(documentURL, response);
      // Wait for the entire snapshot before making it the offline fallback.
      for (let i = 0; i < assets.length; i += 6) {
        const results = await Promise.allSettled(assets.slice(i, i + 6).map(async path => {
          const asset = await fetch(path, { cache: 'reload' });
          if (!asset.ok || new URL(asset.url).origin !== self.location.origin ||
              !typeMatches(asset, new URL(path, self.location.origin).pathname)) throw Error('Incomplete Maps shell: ' + path);
          await cache.put(path, asset);
        }));
        if (results.some(result => result.status === 'rejected')) throw Error('Incomplete Maps shell.');
      }
    } catch (error) {
      await caches.delete(name);
      throw error;
    }
    // Taking over the next request does not reload open maps or navigation.
    if (dedicated) await self.skipWaiting();
  })()));

  self.addEventListener('activate', event => event.waitUntil((async () => {
    const older = (await caches.keys()).filter(key => key.startsWith(prefix) && key !== name);
    // A tab opened before activation may still request files from its old shell.
    if (dedicated) older.pop();
    await Promise.all(older.map(key => caches.delete(key)));
    await self.clients.claim();
  })()));

  async function serve(event, url, navigation) {
    const request = event.request;
    const assetKey = url.search || allowed.has(url.href) ? url.href : paths.get(url.pathname);
    const fallback = async () => {
      const cached = await caches.match(navigation ? documentURL : assetKey, { cacheName: name });
      if (cached || navigation || !dedicated) return cached;
      const previous = (await caches.keys()).find(key => key.startsWith(prefix) && key !== name);
      // Older open pages may use an older versioned URL. Match it exactly.
      if (previous) return caches.match(url.href, { cacheName: previous });
    };

    let network;
    const offline = self.navigator?.onLine === false || (!navigation && offlineClients.has(event.clientId));
    if (!offline) {
      try {
        // Revalidate application code even if an earlier release used the same URL.
        const cache = navigation || (/\.(?:m?js|css|json|webmanifest)$/.test(url.pathname) &&
          !url.pathname.startsWith('/assets/vendor/')) ? 'no-cache' : 'default';
        network = await fetch(request, { cache, signal: AbortSignal.timeout(5000) });
        if (network.type === 'opaqueredirect' || (network.ok && typeMatches(network, url.pathname, navigation))) return network;
      } catch {}
    }

    const saved = await fallback();
    if (!saved) return network || Response.error();
    if (navigation && event.resultingClientId) {
      // Keep the dependencies of this offline launch on the same release.
      if (offlineClients.size >= 32) offlineClients.delete(offlineClients.values().next().value);
      offlineClients.add(event.resultingClientId);
    }
    return saved;
  }

  self.addEventListener('fetch', event => {
    const request = event.request, url = new URL(request.url);
    if (request.method !== 'GET' || url.origin !== self.location.origin) return;
    const navigation = request.mode === 'navigate' && (['/maps.html', '/maps'].includes(url.pathname) ||
      (url.pathname === '/' && dedicated));
    if (!navigation && !paths.has(url.pathname)) return;
    // The shared worker must leave Calculator's common dependencies to its listener.
    if (!dedicated && typeof assetURLs !== 'undefined' && assetURLs.has(url.href)) return;
    event.respondWith(serve(event, url, navigation));
  });

  self.addEventListener('message', event => {
    if (event.data?.type !== 'maps-offline-status' || !event.ports[0]) return;
    event.waitUntil((async () => {
      const cache = await caches.open(name);
      event.ports[0].postMessage({ ready: await shellReady(cache), version });
    })());
  });
})();
