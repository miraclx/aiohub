// The site's service worker (src/push.ts registers it when notifications are turned on): it shows the hub's notifications, and opens the
// page one names when it is tapped. Nothing else: it keeps nothing, and every request the site makes goes to the network as ever.
// A notification is what the hub sent (worker/push.ts): {title, body, open}, `open` a page of this site (#/...).
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('push', event => {
  let sent = {};
  try {sent = event.data ? event.data.json() : {};} catch {sent = {};}
  const title = typeof sent.title === 'string' && sent.title ? sent.title : 'AIOHub';
  const open = typeof sent.open === 'string' && /^#\/[\w/-]*$/.test(sent.open) ? sent.open : '#/';
  event.waitUntil(self.registration.showNotification(title, {body: typeof sent.body === 'string' ? sent.body : '', icon: '/apple-touch-icon.png', data: {open}}));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const open = event.notification.data?.open ?? '#/', url = new URL(`/${open}`, self.location.origin).href;
  event.waitUntil((async () => {
    // A tab of the site already open is brought forward and shown the page; otherwise a new one opens there.
    const tabs = await self.clients.matchAll({type: 'window', includeUncontrolled: true});
    const tab = tabs.find(one => new URL(one.url).origin === self.location.origin);
    if (tab) {
      const shown = await tab.focus().catch(() => tab);
      if (shown && 'navigate' in shown) {const went = await shown.navigate(url).catch(() => null); if (went) return;}
      if (shown) return;
    }
    await self.clients.openWindow(url);
  })());
});
