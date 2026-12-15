# Your first day

For anyone who was just sent a link to a hub: what happens on your first day, and what to expect after it.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="images/member-home-light.png">
  <img alt="Ada’s own page on a phone, open on Home" src="images/member-home.png" width="390">
</picture>

Chi is sent a link by whoever runs their hub. By the evening, Chi is watching on a phone and a TV, with a Home of their own.

## Opening your link

The link opens a page that greets you by name. Choose a password for it, at least 8 characters. Only you know it: it opens your
page on this site, and nobody else is told it, whoever runs the hub included.

Once you’re in, the page may offer a passkey, so next time your fingerprint, face or screen lock opens it instead of the password.
It’s optional, and the password always works.

- If the link says it’s no longer valid, ask whoever runs your hub for a new one.
- If you forget your password, they can send you a new link, and you choose a new password through it.
- If you open the link on another device later, it asks for your password or passkey there.

## Your page

Your page has a few tabs:

- **Home**: the rows your apps show, in order. More on this [below](#your-home).
- **Playback**: how titles play for you, when whoever runs your hub offers it to you.
- **Devices**: what you need to sign in your apps, and every app you’re signed in on.
- **Accounts**: Trakt and MDBList, if you use them.
- **Activity**: what you’ve watched, on which device and how far.
- **You**: your name, your password, watching together, notifications, and how the page looks.

Your name is set by whoever runs the hub. It’s also your username in your apps, so you can see it under You but not change it.

## Signing in your apps

<img alt="Ada’s Devices tab, with what to type into an app" src="images/devices.png" width="390">

Any Jellyfin app works, on a phone, a tablet, a laptop or a TV. Under **Devices**, your page shows three things to type into it:

- **Server**: your hub’s address for apps. Copy it from the page.
- **Username**: your name. Capitals and spaces don’t matter.
- **Password**: your app password.

The app password is not the one you chose for this site. It’s made for you, only for apps, so a password saved in an app never opens
your page. **Sign out everywhere**, at the foot of Devices, signs every app out and replaces it.

Then see [Your apps](apps.md) for the settings that work best in Odin, Strand, Nuvio and others.

- If your page says your profile can’t sign in to a player app yet, it’s still being set up. Give it a few minutes, and if it lasts,
  let whoever runs your hub know.
- If you don’t recognise a device under Devices, sign it out there. Its app has to sign in again before it plays anything.

## Your TV

<img alt="Signing in a TV with Quick Connect" src="images/tv.png" width="390">

Typing a password with a remote is slow, so a TV signs in with Quick Connect instead. Choose Quick Connect on the TV, and it shows a
six-digit code. On your phone, open Devices, type the code under **On a TV** and press Approve. The TV signs in as you within a few
seconds.

## Notifications

Your hub can tell you a few things on your phone or computer, as the device’s own notifications. Turn them on under **You**; your page
offers it once after you join, too. Each device has a switch for each kind:

- You’re near today’s limit, or you’ve reached it, if a daily limit is set for you.
- Trakt needs you to sign in again, or isn’t taking your plays.
- An app isn’t sending your progress, so what you watch there isn’t being marked.
- A player left paused would use up the rest of your daily limit.
- Someone asks you to watch together, and what happens in your watch sessions.

That’s all. It never tells you about what’s new to watch.

- If you’re on an iPhone or iPad, open the hub in Safari, tap Share, then Add to Home Screen, and turn notifications on from there.
  Apple allows them only that way.

## Trakt and MDBList

<img alt="Ada’s Accounts tab, with Trakt connected" src="images/accounts.png" width="390">

If you keep track of what you watch on Trakt or MDBList, connect them under **Accounts**. Connecting only reads: your watchlist, your
lists and what you’ve watched there fill your rows. Nothing is written to them.

Sync is what writes, and it stays off until you turn it on. Right after you sign in to Trakt, your page asks you once whether to turn
Trakt sync on. With it on, what you watch in your apps reaches Trakt. What you watched before you turned it on is sent only if you
say so: your page lists it first, and you can untick anything you’d rather keep off Trakt. **What sync does**, at the foot of Accounts,
says exactly what goes each way.

Once you’ve joined, your accounts are yours alone. Whoever runs the hub can see whether they’re connected and as whom, and can’t
connect, disconnect or switch anything for you.

- If there’s no Trakt card, your hub doesn’t offer Trakt.

## Your Home

Home lists the rows your apps show, in the order they show them. If whoever runs your hub lets you, you can switch rows off, rename
them, drag them into another order, shuffle them and add new ones. What you don’t change keeps following the Home your group has, so
a row added there still reaches you. Each change reaches your apps within a minute or so.

Your daily rows are picked for you each day, and each says why. [A family’s evening](evening.md#your-daily-rows) shows how they work.

- If a content limit is set for you, your rows and search show only titles rated for it.
- If Home has no Add row, changing it is turned off for you. Your page says so where the button would be.

## Who sees what

Whoever runs your hub can see what you watch in your apps (how far, on which device, roughly where, and the version), your devices,
your Home and settings, your daily rows and why each was picked, whether your accounts are connected and as whom, whether watching
together is on, on how many devices your notifications are on, and the setup behind your apps, which holds your MDBList key if you
gave one.

They can’t see your passwords, which browsers you’re signed in on, your Trakt sign-in, or the list of what was synced for you. Your
hub doesn’t keep what you search for in your apps, but the hosting service’s request log holds it for a few days, and whoever runs
the hub can read that log.

Other people in your hub see only your name, and only if you turn on watching together or share a list.

[Privacy](../PRIVACY.md) has the detail: everything a hub keeps, why, and for how long.

## Leaving

If you want out, **Leave this hub** is at the foot of You. It signs your apps out and stops your syncs, and deletes nothing. Your
page then says only that you left.

Whoever runs the hub decides what happens next. They can bring you back, and your apps sign in again with a new app password. Or
they can remove you, which deletes your plays, devices, settings and connected accounts.

Only you can leave. Whoever runs the hub can’t do it for you.

---

Next: [A family’s evening](evening.md), [Watching together](watching-together.md), [Your apps](apps.md), or [all the docs](README.md).
