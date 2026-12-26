// The site's service worker (src/push.ts registers it when notifications are turned on): it shows the hub's notifications, and opens the
// page one names when it is tapped. Nothing else: it keeps nothing, and every request the site makes goes to the network as ever.
// A notification is what the hub sent (worker/push.ts): {title, body, open, act?, who?, what?}, `open` a page of this site (#/...), `act`
// the buttons it has where the device shows them (ACTS: each one's name and words, here), `who` the name its line says, for an invite and
// a Watched with ask, and `what` the title an ask says. An iPhone shows none: a tap there opens the page, as everywhere.
const ACTS = {leave: [['leave', 'Leave']], invite: [['join', 'Join'], ['no', 'Not now']], with: [['yes', 'Yes, I did'], ['no', 'No, I didn’t']]};
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('push', event => {
  let sent = {};
  try {sent = event.data ? event.data.json() : {};} catch {sent = {};}
  const title = typeof sent.title === 'string' && sent.title ? sent.title : 'AIOHub';
  const open = typeof sent.open === 'string' && /^#\/[\w/-]*$/.test(sent.open) ? sent.open : '#/', who = typeof sent.who === 'string' && sent.who.length <= 200 ? sent.who : '';
  const what = typeof sent.what === 'string' && sent.what.length <= 300 ? sent.what : '';
  // (An invite with no name to answer by, or an ask with no name or title, has no buttons: a tap opens the page.)
  const act = Object.hasOwn(ACTS, sent.act) && (sent.act !== 'invite' || who) && (sent.act !== 'with' || (who && what)) ? sent.act : '';
  event.waitUntil(self.registration.showNotification(title, {body: typeof sent.body === 'string' ? sent.body : '', icon: '/apple-touch-icon.png', data: {open, ...(act ? {act} : {}), ...(act && who ? {who} : {}), ...(act === 'with' ? {what} : {})},
    ...(act ? {actions: ACTS[act].map(([action, words]) => ({action, title: words}))} : {})}));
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
/* Asks the site, with this browser's own sign-in (same-origin, so it meets the rule every change meets: worker/api.ts). Whether it did. */
const ask = (path, body) => fetch(path, {method: 'POST', credentials: 'same-origin', headers: {'content-type': 'application/json'}, body: JSON.stringify(body)}).then(answer => answer.ok, () => false);
/* A tap on a notification (`action` '') or on one of its buttons. Each holds no id: the site finds what it was about by when it was shown
   (`before`, unix seconds), so an old one never acts on a later watch session.
   - Leave: the watch session it was about is left (worker/api.ts, together/now/leave: the one they are in, if it began before this was
     shown), and said so.
   - Join or Not now, on an invite: that invite is answered (together/invite/join or /no: the one not answered yet from whoever it names,
     begun before this was shown; worker/together.ts, invitedBy). Join says so; Not now closes quietly.
   - Yes, I did or No, I didn't, on a Watched with ask: that ask is answered (together/with/ask/yes or /no: the one waiting from whoever it
     names, of the title it says, asked before this was shown; worker/together.ts, askedBy). Yes says so; No closes quietly.
   When it can't be done (signed out here, or a person's page opened beside the manager's, whose sign-in this is; or the watch session
   ended, or it was answered already), their page opens instead, where the bar has Leave, and Join and Not now, and their Needs a look the
   two answers to an ask. */
async function clicked(notification, action) {
  notification.close();
  const data = notification.data ?? {}, open = data.open ?? '#/', before = Math.floor((notification.timestamp || Date.now()) / 1000);
  const said = (title, body) => self.registration.showNotification(title, {body, icon: '/apple-touch-icon.png', data: {open}});
  if (data.act === 'leave' && action === 'leave') {
    if (!await ask('/api/together/now/leave', {before})) return show(open);
    return said('You Left the Watch Session', 'What you play now is yours alone.');
  }
  if (data.act === 'invite' && (action === 'join' || action === 'no') && data.who) {
    if (!await ask(`/api/together/invite/${action}`, {from: data.who, before})) return show(open);
    if (action === 'join') return said(`You Joined ${data.who}’s Watch Session`, `What ${data.who} plays now counts for you too.`);
    return;
  }
  if (data.act === 'with' && (action === 'yes' || action === 'no') && data.who && data.what) {
    if (!await ask(`/api/together/with/ask/${action}`, {from: data.who, what: data.what, before})) return show(open);
    if (action === 'yes') return said('Added to Your History', `${data.what}, watched with ${data.who}.`);
    return;
  }
  return show(open);
}
self.addEventListener('notificationclick', event => event.waitUntil(clicked(event.notification, event.action)));
