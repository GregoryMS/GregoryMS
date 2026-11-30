/* Earthquake background notifications; live feeds are never cached here. */
'use strict';
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('push', event => {
  let message = {};
  try { message = event.data?.json() || {}; } catch (_) {}
  let url;
  try { url = new URL(message.url || '/', self.location.origin); } catch (_) { url = new URL('/', self.location.origin); }
  const noaaBulletin = url.origin === 'https://www.tsunami.gov' && /^\/events\/.+\.txt$/.test(url.pathname);
  event.waitUntil(self.registration.showNotification(message.title || 'Gregle Earthquakes', {
    body: message.body || 'Open Earthquakes for the latest activity.',
    icon: '/assets/earthquakes-app/icon-192.png', badge: '/assets/earthquakes-app/icon-192.png',
    tag: message.tag || 'gregle-earthquakes',
    data: {url: url.origin === self.location.origin || noaaBulletin ? url.href : self.location.origin + (self.location.hostname === 'earthquakes.gregle.uk' ? '/' : '/earthquakes.html')},
  }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = event.notification.data?.url || self.location.origin + '/';
  event.waitUntil((async () => {
    if (new URL(url).origin !== self.location.origin) return self.clients.openWindow(url);
    const windows = await self.clients.matchAll({type:'window', includeUncontrolled:true});
    for (const client of windows) {
      if (new URL(client.url).origin === self.location.origin) {
        await client.navigate(url);
        return client.focus();
      }
    }
    return self.clients.openWindow(url);
  })());
});

