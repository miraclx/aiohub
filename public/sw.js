// The site's service worker (src/push.ts registers it when notifications are turned on): it shows the hub's notifications, and opens the
// page one names when it is tapped. Nothing else: it keeps nothing, and every request the site makes goes to the network as ever.
// A notification is what the hub sent (worker/push.ts): {title, body, open, act?}, `open` a page of this site (#/...), `act` a button it
// has where the device shows them (ACTS: its words, here). An iPhone shows none: a tap there opens the page, as everywhere.
const ACTS = {leave: 'Leave'};
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('push', event => {
  let sent = {};
  try {sent = event.data ? event.data.json() : {};} catch {sent = {};}
  const title = typeof sent.title === 'string' && sent.title ? sent.title : 'AIOHub';
  const open = typeof sent.open === 'string' && /^#\/[\w/-]*$/.test(sent.open) ? sent.open : '#/', act = Object.hasOwn(ACTS, sent.act) ? sent.act : '';
  event.waitUntil(self.registration.showNotification(title, {body: typeof sent.body === 'string' ? sent.body : '', icon: '/apple-touch-icon.png', data: {open, ...(act ? {act} : {})},
    ...(act ? {actions: [{action: act, title: ACTS[act]}]} : {})}));
});
/* A tab of the site already open is brought forward and shown the page; otherwise a new one opens there. */
async function show(open) {
  const url = new URL(`/${open}`, self.location.origin).href, tabs = await self.clients.matchAll({type: 'window', includeUncontrolled: true});
  const tab = tabs.find(one => new URL(one.url).origin === self.location.origin);
  if (tab) {
    const shown = await tab.focus().catch(() => tab);
    if (shown && 'navigate' in shown) {const went = await shown.navigate(url).catch(() => null); if (went) return;}
    if (shown) return;
  }
  await self.clients.openWindow(url);
}
/* A tap on a notification (`action` '') or on its button. Leave: the watch session it was about is left from here (worker/api.ts,
   together/now/leave: the one they are in, if it began before this was shown), with this browser's own sign-in, and said so; when that
   can't be done (signed out here, or it ended), their page opens instead, where the bar has Leave. */
async function clicked(notification, action) {
  notification.close();
  const open = notification.data?.open ?? '#/';
  if (action !== 'leave' || notification.data?.act !== 'leave') return show(open);
  const left = await fetch('/api/together/now/leave', {method: 'POST', credentials: 'same-origin', headers: {'content-type': 'application/json'}, body: JSON.stringify({before: Math.floor((notification.timestamp || Date.now()) / 1000)})}).then(answer => answer.ok, () => false);
  if (!left) return show(open);
  await self.registration.showNotification('You left the watch session', {body: 'What you play now is yours alone.', icon: '/apple-touch-icon.png', data: {open}});
}
self.addEventListener('notificationclick', event => event.waitUntil(clicked(event.notification, event.action)));
