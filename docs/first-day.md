# Your first day

Someone has invited you to their hub: a streaming service of their own, with a Home made for you. Here is your first day, and what
to expect after it.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="images/member-home-light.png">
  <img alt="Nora’s own page on a phone, open on Home: their rows, with a daily row near the top" src="images/member-home.png" width="320">
</picture>

Nora is sent a link by whoever runs their hub. By the evening, Nora is watching on a phone and a TV, with a Home of their own.

## Opening your link

The link opens a page that greets you by name. Choose a password for it, at least 8 characters long. Only you know it. It opens your
page on this site, and nobody else is told it, not even whoever runs the hub.

Once you’re in, the page may offer you a passkey, so that next time your fingerprint, face or screen lock opens the page instead of
the password. It’s optional, and the password always works. You can add or remove a passkey any time under **You → Passkeys**.

- If the link says it’s no longer valid, ask whoever runs your hub for a new one.
- If you forget your password, they can send you a new link, and you choose a new password through it.
- If you open the link on another device later, it asks for your password or passkey there.

## Your page

Your page has a few tabs:

- **Home**: the rows your apps show, in order. More on this [below](#your-home).
- **Playback**: how titles play for you, if whoever runs your hub lets you change it. [More under Playback](watching.md#more-under-playback).
- **Connect**: in three parts. **Getting into the apps**: your login for any app, Quick Connect for a TV, and which app to get for each screen. **Your profile circles**: each circle with its shared TVs on its card, then your profile PIN. **Your sign-ins**: every app signed in with your own login, the ones used this week first.
- **Accounts**: Trakt and MDBList, if you use them.
- **Activity**: what you’ve watched, on which device and how far.
- **You**: your name, password and passkeys, and your daily limit if you have one. It also holds watching together,
  notifications, how the page looks, and every browser you’re signed in on. If you don’t recognise one of those browsers, sign it
  out there.

Your name is set by whoever runs the hub. It’s also your username in your apps, so you can see it under **You** but not change it.
Under **You → Name** you can choose what you are called in the hub. Only you see it; your app login username is under **Connect**.
Tap your picture under **You** to choose one from the avatar packs or paste an https image link. Tap a picture, or **Choose for me**
for one at random, and it shows large at the top; **Use this picture** makes it yours. The packs come from the places whoever runs
the hub has chosen, the default gallery to start with. They can also set your picture for you.

## Signing in your apps

<img alt="Sign in to an app: the server, username and app password to type in" src="images/devices.png" width="300" align="right">

Any Jellyfin app works, on a phone, a tablet, a laptop or a TV. Under **Connect**, your page shows three things to type into it:

- **Server**: your hub’s address for apps. Copy it from the page.
- **Username**: the one shown there, made from your name (Ada’s TV signs in as adas-tv). Copy it as it is; capitals don’t matter.
- **Password**: your app password.

The app password is not the one you chose for this site. It’s made for you, only for apps, so a password saved in an app can never
open your page. Whoever runs your hub can see it too, so they can help you set up a device. **Rotate the password**, in the line under
your app login on Connect, signs out every app and gives you a new app password.

Then see [Your apps](apps.md) for the settings that work best in Odin, Strand, Nuvio and others.

- If your page says your profile can’t sign in to a player app yet, your hub is still getting it ready. Give it a few minutes, and
  if the message stays, let whoever runs your hub know.
- If you don’t recognise a device under **Connect**, sign it out there. Its app then has to sign in again before it can play
  anything.

<br clear="right">

## Quick Connect

<img alt="Approving a TV’s Quick Connect code on a phone" src="images/tv.png" width="300" align="right">

Typing a password with a remote is slow, so apps offer Quick Connect instead. It isn’t only for TVs: any app that offers it works on a
tablet, phone or computer too. Choose Quick Connect in the app, and it shows a six-digit code. On your phone, open **Connect**, type
the code under **Quick Connect** and press **Approve**. The app signs in as you within a few seconds.

To start a shared TV in a profile circle, use the circle’s own Quick Connect block: [A TV the family shares](#a-tv-the-family-shares).

If the app shows a link instead, open it on your phone. The page asks who the device is for: press **Approve** next to your name, and
the device signs in as you. If your phone isn’t signed in to your page yet, it asks for your name and your password for this site
first.

<br clear="right">

## A TV the family shares

One TV, several people, and each of them wants their own Home and history on it. A profile circle gives that TV one login and a
profile picker, the way a streaming service asks “Who’s watching?”.

**Nora makes the circle.** Under **Connect → Your profile circles**, Nora presses **+ New circle** and names it Living room. The circle
gets its own username and password, shown on its card whenever Nora opens it. Nora manages it, and Theo and Keji join with its
join code (more on inviting below).

**Nora signs the TV in once.** In the TV’s app, Nora types the server, the circle’s username and its password. Or Nora opens the
circle, chooses who the TV starts as, and types the TV’s code into the circle’s **Quick Connect** block; no PIN is asked there,
because Nora is already signed in on the site. Either way, the TV now shows only the people in Living room.

**Everyone picks their own profile.** Theo picks Theo and gets Theo’s Home, history and settings; Keji picks Keji. Anyone can
protect their profile with a PIN of four or more digits, at the end of **Connect → Your profile circles**, asked when someone picks or switches to
them inside a circle and never anywhere else. Nora drags the people in the circle into the order the picker shows.

**A PIN typed wrong.** Five wrong PINs go by: a TV remote makes mistakes easy. After that, each wrong one makes the next try wait,
longer each time: a minute, then 5 minutes, then 15, then an hour, on every device in the circle, and the TV says how long. The right PIN
ends it, and so does a day with no wrong one. If Theo’s profile ends up waiting because someone else kept guessing, Theo’s **Connect**
says so beside Living room, with **Clear it**, which ends the wait at once. Setting a new PIN clears it too, and whoever runs the hub can
clear it from Theo’s page. At the ninth wrong PIN in a row Theo gets a notification. Nothing ever locks for good: the longest wait is an
hour.

**Theo sees the devices.** Under **Connect → Your profile circles**, the Living room card lists, under its people, each device signed
in with the circle’s login (a TV, a phone, a computer), each with an icon for its kind: “On you now”, “Last on you 2 days ago” or “Not
on you yet”. Theo sees whether one is on Theo, and Nora, who manages the circle, sees who each is on. If one was on Theo when Theo
wasn’t there, **Wasn’t you? Set a PIN** under it (or **Change
your PIN**, with one set) opens Theo’s PIN. **Switch profile** beside one that is on Theo sends it to choosing who’s watching, still
signed in to the circle, so the next person just picks their profile. Theo signing out everywhere, or getting a new app password, does
the same to a circle device on Theo, and leaves one on anyone else as it is.

**Nora invites Priya.** Nora shares the circle’s link, its QR code or its 6-digit join code, and Priya joins from their own page
(**Connect → Your profile circles → Join with a code** for the code). A code works for 10 minutes, as often as needed; **New code** and
**New link** replace the old ones. Nora can also pick Priya from the hub and send an invitation, which waits on Priya’s page for
two weeks until they join or decline. When Priya joins, the circle’s other managers get a notification. Only whoever runs the hub can put someone in a circle without asking them. To share the
work, Nora presses **Manager** next to Theo; a circle can have several managers, and whoever runs the hub manages every circle.

**Keji leaves.** Keji presses **Leave** on the circle, or a manager removes Keji. Keji stops playing through Living room at once, and if a manager removed Keji, Keji gets a notification saying so.
A device Keji signed in through the circle goes back to the circle’s profile picker for 30 days, so whoever else uses it picks a
profile without signing in again; everyone else’s devices carry on. The last manager hands the role to someone before leaving, and
when the last person leaves, the circle goes. A circle whoever runs the hub made needs no manager of its own and stays even with nobody
in it. Keji can join again with a link or an invitation.

**Nora switches the profile on the TV.** On the circle’s card, under **Signed in**, each TV says who it’s on now, by the name they
chose: “On Priya now”, or “At the profile picker”. Priya left the TV on their profile and went to bed, so Nora presses **Switch
profile** beside it, just as if Nora were at the TV. The TV goes to choosing who’s watching, still signed in to Living room, so the next
person just picks their profile, and Priya stays signed in on their own devices. It’s quiet: nobody gets a notification.

**Nora cuts a device off.** On the circle’s card, under **Signed in**, **Sign out** beside a TV signs it out of the circle; it can
sign in again with the circle’s login. **Rotate the password**, under its login, gives the circle a new password and signs out every device signed in through it. The
username stays, so each TV only needs the new password. **Delete** signs out those devices too and ends the circle’s login and
link; its people stay in the hub.

**Nora renames the circle.** Living room becomes Den, and its username becomes `circle-den` to match, so the login always says the
circle’s name. Devices already signed in stay signed in. A device signing in afresh uses `circle-den`, which the circle’s card shows; the
old username stops working straight away.

## Notifications

Your hub can tell you a few things on your phone or computer, as the device’s own notifications. Turn them on under **You**. Your
page also offers this once, after you join. Each device has a switch for each kind of notification:

- You’re near today’s limit, or you’ve reached it, if a daily limit is set for you.
- Trakt needs you to sign in again, or isn’t taking your plays.
- An app isn’t sending your progress, so what you watch there isn’t being marked.
- A player has been left paused or stuck on one spot for a while.
- An app signs in as you, someone changes your profile PIN or keeps typing it wrong, your circles change, or you become a circle’s
  manager.
- Your profile is opened on a circle’s TV. This one is off until you turn it on.

When something is yours to put right (Trakt needs you to sign in again, an app isn’t sending your progress, a player was left on one
spot, or your PIN is waiting), the top of your page says so too, under **Needs a look**, whether or not notifications are on.
- Someone asks you to watch together, and what happens in your watch sessions.

That’s all. It never tells you about what’s new to watch.

- If you’re on an iPhone or iPad, open the hub in Safari, tap Share, then Add to Home Screen, and turn notifications on from there.
  Apple allows them only that way.

Swiped one away before you read it? **Recent**, under your switches, keeps every notification your hub sent you in the last 30 days,
newest first, with when it came. If one reached none of your devices, it says so there. The list is yours alone.

## Trakt and MDBList

<img alt="Nora’s Trakt card, connected, with sync on" src="images/accounts.png" width="300" align="right">

If you keep track of what you watch on Trakt or MDBList, connect them under **Accounts**. Connecting only reads from them: your
watchlist, your lists and what you’ve watched there fill your rows. Nothing is written to them. MDBList asks for your own API key,
which you’ll find on mdblist.com under Preferences, API Access.

Sync is what writes to them, and it stays off until you turn it on. Right after you sign in to Trakt, your page suggests turning
Trakt sync on, marked Recommended. With it on, what you watch in your apps reaches Trakt.

What you watched before you turned sync on is sent only if you say so. Your page lists it first, and you can untick anything you’d
rather keep off Trakt. **Accounts → What sync does**, at the foot of the tab, says exactly what goes each way, and **What was
synced** lists what went.

With Trakt connected, its card offers two more things:

- **See now list**: choose one of your Trakt lists, or make one called See now. Its titles come first in your Watchlist row. With
  Trakt sync on, a title leaves the list once you start it.
- **Shared with the hub**: share any of your Trakt lists, or lists you liked there. Everyone here can then add them to their Home,
  as one row named for you. They see each list’s name and titles, and nothing else of yours.

Once you’ve joined, your accounts are yours alone. Whoever runs the hub can see whether they’re connected and as whom. They can’t
connect, disconnect or switch anything for you.

- If you want an account’s rows off your apps, **Manage → Disconnect** on its card takes them away and stops its sync. Nothing on
  Trakt or MDBList itself changes, and connecting again brings the rows back.
- If there’s no Trakt card, your hub doesn’t offer Trakt.

<br clear="right">

## Your Home

Home lists the rows your apps show, in the order they show them. Recently Watched, New for you and Recommended need no account.
Watchlist, My lists and Lists I liked fill up once you connect Trakt or MDBList. Until a row has something for you it waits in its
place, dimmed, saying what fills it, and your apps leave it out.

If whoever runs your hub lets you, you can change your rows: switch them off, rename them, drag them into another order, shuffle them
and add new ones. Whatever you don’t change keeps following your group’s Home, so a row added there still reaches you. A change shows
the next time your app opens Home.

A list you make or rename on Trakt or MDBList reaches My lists within a day. To have it sooner, open My lists on Home and press
**Check my lists now**.

Your daily rows are picked for you each day, and each one says why. [How daily rows are picked](daily-rows.md) shows how.

- If a content limit is set for you, your rows and search show only titles rated for it.
- If Home has no Add row button, your page says in its place what’s turned off for you: adding rows, or changing Home at all.
  Whoever runs your hub can turn it on.

## Who sees what

Whoever runs your hub can see:

- what you watch in your apps: how far you got, on which device, roughly where, and which version
- your devices and your app password, so they can help you sign in an app
- which profile circles you belong to, their logins, passwords and invitations (never your profile PIN)
- the name you chose to be called, beside the name they gave you
- your Home and your settings
- your daily rows, and why each was picked
- whether your accounts are connected, and as whom
- whether watching together is on
- on how many devices your notifications are on
- the settings your hub keeps on its servers for your apps, which include your MDBList key if you gave one

They can’t see the password you chose for this site, which browsers you’re signed in on, the notifications your hub sent you, your
Trakt sign-in, or the list of what was synced for you.

Your hub doesn’t keep what you search for in your apps. The hosting service’s request log does hold your searches for three to
seven days, and whoever runs the hub can read that log.

Other people in your hub see nothing of yours unless you turn on watching together or share a list. With watching together on, they
see your name. In a watch session, the others are told what you play, and each play you share shows on their Activity. A list you
share shows them its name and its titles.

[Privacy](../PRIVACY.md) has the detail: everything a hub keeps, why, and for how long.

## Leaving

If you want out, **You → Leave this hub** is at the foot of the page. It signs your apps out and stops your syncs. It deletes
nothing. Your page then says only that you left.

Whoever runs the hub decides what happens next. They can bring you back, and your apps then sign in again with a new app password.
Or they can remove you, which deletes your plays, devices, settings and connected accounts.

Only you can leave. Whoever runs the hub can’t do it for you.

---

Next: [Your apps](apps.md), then [Watching](watching.md).
