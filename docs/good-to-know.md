# Good to know

Quick answers, each with a link to its page. Running the hub and something’s wrong for everyone? That list is in
[Keep it running](keep-it-running.md#somethings-wrong).

## Something’s wrong?

### My app won’t sign in

Copy the **Server**, **Username** and **Password** from **Connect** into the app. The password is your app password, never the one
for your page. If the app shows a message, look it up [below](#what-a-message-means). Still stuck? Tell your manager.

### It won’t play

If the only stream names a reason, it’s [today’s limit](#limit-reached) or [a watch session](#someone-leading). If it says
“Not playing right now. Try again later.”, or nothing plays on any title, tell your manager.

### A row is gone

A row with nothing in it for you right now stays off your apps until it has something. Your page keeps it in its place and says
what fills it, like “Needs Trakt or MDBList” or “No pick today, picks again tomorrow at 7:00 AM”. Gone from **Home** on your page
too? Ask your manager. [Rows](your-home.md#rows)

### Today’s limit

It starts again at midnight UTC, and your page says how long until then. Only your manager can add to today, so tell them if it
can’t wait. [When a limit applies](playing.md#when-a-limit-applies)

## Questions

### For everyone

- [Why does a title start in the wrong language?](apps.md#strand) Your app’s own audio or subtitle setting wins over the site’s.
- [Why does Strand play a dub?](apps.md#strand) Its “Original” plays the file’s default track, which is often a dub.
- [Why don’t new rows show in Nuvio?](apps.md#nuvio) Nuvio shows them after it refreshes its libraries.
- [How do a few of us share a TV and keep our own profiles?](shared-screen.md) Make a circle, and sign the TV in with it once.
- [Does a download count as watched?](playing.md#downloads) No. It shapes your rows, and is never marked watched.
- [How do I get notifications on an iPhone?](first-day.md#notifications) Add the hub to your Home Screen from Safari, and turn
  them on there.
- [Can the manager see what I watch?](who-sees-what.md) Yes, and never your page’s password, your browsers or your
  Trakt sign-in.
- [Why is a row of mine different today?](your-home.md#daily-rows-and-why-each-is-there) Daily rows are picked each day, and again
  after you finish something.
- [How do I keep a daily row I like?](your-home.md#keep-swap-or-less-like-this) Tap it on your **Home** tab and press Keep, the button that names the row.
- [What do ⚡, ⏳ and ☁️ mean on a stream?](playing.md#streams-their-labels-and-skip-buttons) ⚡ plays at once, ⏳ once it has
  downloaded, ☁️ at once from your library.
- [Someone watched with me on my profile. Can it count for them?](watching-together.md#watched-with-afterwards) Yes: name them
  afterwards, and it counts once they say yes.
- [Where’s my year?](your-home.md#your-year) On your page from 26 December, with its ten titles in your first daily row.

### For the manager

- [Do my people need Stremio?](apps.md) No, only a Jellyfin app on a phone, a computer or a TV.
- [How do visitors watch on our TV?](people.md#a-guest-for-visitors) Add a Guest to its circle, and what visitors watch
  goes into Guest’s history.
- [What does it cost?](setup.md#what-it-costs) Your debrid account; the rest runs on free plans.
- [Do I need a debrid account?](sources.md#debrid-accounts) Only for Your library and the torrent sources. A source that plays on
  its own, added by its link, is enough to start.
- [Why does Real-Debrid stop when two people watch?](sources.md#debrid-accounts) It allows one IP address at a time.
- [What if my debrid account fails?](keep-it-running.md#your-debrid-account) A source added by its link plays on. Connect a second
  account under **Hub → Sources** and move people onto it, or add a second debrid service to your AIOStreams setup.
- [Does the hub move back to a server by itself?](keep-it-running.md#servers-and-the-backup) No. Drag it back to the top when
  you trust it again.
- [Why do a newly limited person’s rows look short?](limits.md#content-limits) Their titles’ ratings are still being looked up.
- [Can I host hubs for friends on my site?](dev/limits.md#hosting-for-others) You can, though their keys and history then sit with
  you.
- [Does updating sign anyone out?](keep-it-running.md#updating) No. Every app stays signed in.

## What a message means

The exact words you may see, and what to do about each.

<a id="invalid-login"></a>
### Invalid username or password
The app needs the username and app password from **Connect**, never your page’s password.
[Signing in your apps](first-day.md#signing-in-your-apps)

<a id="not-ready"></a>
### This profile is not ready to play yet
Your hub is still setting up your login. Try again in a few minutes, and tell your manager if it stays.
[Signing in your apps](first-day.md#signing-in-your-apps)

<a id="too-many-tries"></a>
### Too many tries. Wait ten minutes.
Too many wrong passwords. Wait up to ten minutes, then use the app password from **Connect**.
[Signing in your apps](first-day.md#signing-in-your-apps)

<a id="cant-sign-in-now"></a>
### Couldn’t sign in just now. Try again in a few minutes.
Your hub couldn’t reach its servers just then. Try again in a few minutes; if it lasts half an hour, your manager is told.
[Signing in your apps](first-day.md#signing-in-your-apps)

<a id="link-not-valid"></a>
### This link is no longer valid. Ask for a new one.
The link was replaced with a new one. Ask your manager for it. [Opening your link](first-day.md#opening-your-link)

<a id="limit-reached"></a>
### Today’s limit is reached.
Your daily limit, or the whole hub’s, is used up for today. Browsing still works, and plays start again at midnight UTC.
[When a limit applies](playing.md#when-a-limit-applies)

<a id="not-playing"></a>
### Not playing right now.
Nothing new plays for you for the moment, and browsing still works. Your manager can say when it plays again.

<a id="someone-leading"></a>
### Another screen is leading your watch session.
Someone else’s play leads your watch session. Play the same title, or leave the session.
[What counts](watching-together.md#what-counts)

<a id="app-no-progress"></a>
### Looks like you’re watching on Strand, but it isn’t sending your progress. Check it’s up to date.
That app (the message names it) plays without telling your hub how far you got, so what you watch there isn’t marked. Update the
app. [Your apps](apps.md)

<a id="trakt-sign-in-again"></a>
### Trakt needs you to sign in again.
Open **Accounts → Trakt** and sign in again. What goes to Trakt waits until you do. [Trakt and MDBList](trakt-and-mdblist.md#connect)

<a id="trakt-locked"></a>
### Trakt isn’t taking your plays: your Trakt account is locked.
Trakt itself is turning your plays away, so sort it out on trakt.tv. If the message says “Trakt isn’t taking your plays: a list or
your watchlist is full on Trakt.”, make room there. Your hub keeps whatever it couldn’t send until Trakt takes it.

<a id="history-not-back"></a>
### Some of your history isn’t back in your apps yet. It keeps trying by itself.
Your hub has moved to another server, and a little of your history is still on its way. There’s nothing you need to do.

<a id="device-no-notifications"></a>
### This device no longer takes notifications. Turn them on again.
Under **You**, turn notifications on again on this device. [Notifications](first-day.md#notifications)

<a id="mdblist-refused-key"></a>
### MDBList refused this key. A new key from MDBList puts it right.
Get a new key from [MDBList](https://mdblist.com/preferences/) and paste it where the old one was.

<a id="their-apps-cant-sign-in"></a>
### Their apps can’t sign in. Check their debrid account and their setup.
For the manager: one person’s apps have failed to sign in for half an hour. Check their debrid account under **Hub → Sources**,
then their setup under **Hub → General → Advanced**. It goes away the next time they sign in.
[Keep it running](keep-it-running.md#advanced)

<a id="nothing-can-play"></a>
### Nothing can play yet. Connect a debrid account under Hub, Sources, or add a source there by its link.
For the manager: no debrid account is connected, and no source added by its link is on, so nothing plays for anyone. Connect
an account, or add a source by its link, under **Hub → Sources**. Everyone else is told only that the hub is still being set up.
[Where it plays from](sources.md#debrid-accounts)

<a id="hub-being-set-up"></a>
### Nothing can play yet. Your hub is still being set up.
Your manager hasn’t finished choosing where your hub plays from. Titles play once they have, with nothing for you to do. If it
lasts, let them know.

<a id="trakt-app-refused"></a>
### Trakt is refusing the hub’s Trakt app. Check its keys on trakt.tv.
For the manager: Trakt has turned down the hub’s own Trakt app for half an hour. Check that the app still exists on trakt.tv and
that its client ID is the one your site was given. [Turn on Trakt](setup.md#turn-on-trakt)

<a id="aiostreams-not-taking-setups"></a>
### AIOStreams is not taking new setups right now. Try again in an hour.
For the manager: that AIOStreams server is too busy to take a new setup. Try again in an hour, or use another server on the Stream
server list. [Servers and the backup](keep-it-running.md#servers-and-the-backup)

<a id="no-backup"></a>
### No backup downloaded in 7 days.
For the manager: download one under **Hub → General**. [Backups and the Hub code](keep-it-running.md#backups-and-the-hub-code)

---

Next: [The words](words.md).
