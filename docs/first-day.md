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
- **Connect**: what you need to sign in your apps with your own login, Quick Connect, your profile circles, apps for each screen, and every app you’re signed in on.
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
- **Username**: your name. Capitals and spaces don’t matter.
- **Password**: your app password.

The app password is not the one you chose for this site. It’s made for you, only for apps, so a password saved in an app can never
open your page. Whoever runs your hub can see it too, so they can help you set up a device. **Connect → Rotate password**, in the app
login card, signs out every app and gives you a new app password.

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

To start a device in a profile circle, open that circle under **Connect → Profile circles** and use its own Quick Connect block.
Choose the profile it signs in as if the circle has more than one; no profile PIN is asked here, because you are already signed in
to the site. The device starts as that person in the circle and can switch to other people in it inside the app.

If the app shows a link instead, open it on your phone. The page asks who the device is for: press **Approve** next to your name, and
the device signs in as you. If your phone isn’t signed in to your page yet, it asks for your name and your password for this site
first.

<br clear="right">

## Profile circles

A profile circle is a shared app login for a set of people, made from **Connect**. Everyone you invite joins it and still picks their
own profile inside AIOStreams, with their own Home, history, settings and devices. A circle is only a gate: it doesn’t change
anyone’s setup or play history.

- **Make one** from **Connect → + New circle** under Profile circles. You get a circle username and password, shown in its card whenever
  you open it.
- **Invite people** by sharing its link, QR code or 6-character join code. The code works for 10 minutes from when it is made and
  can be used more than once until it expires; its line counts down and says **Expired** when it does. Only **New code** or **New
  link** makes a new one; **New link** also replaces the link. Whoever manages the circle can also invite someone directly by choosing
  them in the hub; that invitation waits on their page until they join or it is canceled.
- **Join** from an invitation or link on your own page, or type the join code under **Connect → Profile circles → Join with code**.
  Members can leave at any time; the owner can invite, remove or reorder members, and only whoever runs the hub can add someone
  directly without an invitation. Leaving or being removed
  stops you playing through that circle, but that device stays in its circle picker so someone else’s profile can be picked without
  signing in again; other people’s devices stay signed in. To cut a device off completely, rotate the circle’s password. If the owner leaves, ownership passes to the next member in order; the
  last member leaving deletes the circle.
- **Reorder** the people in a circle by dragging them where you manage the circle; that is the order the app’s profile picker uses.
- **Rotate password** changes the circle’s password and signs out every device signed in through it. The username stays the same.
  Deleting the circle also stops its sign-in and invite link.
- **Profile PIN**: choose at least four digits under **Connect → Profile PIN**, under the circles. It is used only for circles,
  never for your own login or personal Quick Connect. It’s optional and asked when someone picks or switches to your profile inside
  a circle on an AIOStreams app.
- Whoever runs the hub can administer every circle too: add, remove or reorder people, manage its login, password, invitations and
  links, and delete it. They see whether someone has a profile PIN and can set, replace or remove it, but never see the PIN itself.

## Notifications

Your hub can tell you a few things on your phone or computer, as the device’s own notifications. Turn them on under **You**. Your
page also offers this once, after you join. Each device has a switch for each kind of notification:

- You’re near today’s limit, or you’ve reached it, if a daily limit is set for you.
- Trakt needs you to sign in again, or isn’t taking your plays.
- An app isn’t sending your progress, so what you watch there isn’t being marked.
- A player has been left paused or stuck on one spot for a while.
- An app signs in as you, someone changes your profile PIN, or your circles change.
- Someone asks you to watch together, and what happens in your watch sessions.

That’s all. It never tells you about what’s new to watch.

- If you’re on an iPhone or iPad, open the hub in Safari, tap Share, then Add to Home Screen, and turn notifications on from there.
  Apple allows them only that way.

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

- If you want an account’s rows off your Home, **Manage → Disconnect** on its card takes them away and stops its sync. Nothing on
  Trakt or MDBList itself changes, and connecting again brings the rows back.
- If there’s no Trakt card, your hub doesn’t offer Trakt.

<br clear="right">

## Your Home

Home lists the rows your apps show, in the order they show them. Recently Watched, New for you and Recommended need no account.
Watchlist, My lists and Lists I liked fill up once you connect Trakt or MDBList.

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

They can’t see the password you chose for this site, which browsers you’re signed in on, your Trakt sign-in, or the list of what was
synced for you.

Your hub doesn’t keep what you search for in your apps. The hosting service’s request log does hold your searches for three to
seven days, and whoever runs the hub can read that log.

Other people in your hub see nothing of yours unless you turn on watching together or share a list. With watching together on, they
see your name. In a watch session, the others are told what you play, and each play you share shows on their Activity. A list you
share shows them its name and its titles.

[Privacy](../PRIVACY.md) has the detail: everything a hub keeps, why, and for how long.

## Leaving

If you want out, **You → Leave this hub** is at the foot of the page. It signs your apps out and stops your syncs. It deletes
nothing. If you own a profile circle, ownership passes to its next member in order, or the circle is deleted if you were the last one. Your page
then says only that you left.

Whoever runs the hub decides what happens next. They can bring you back, and your apps then sign in again with a new app password.
Or they can remove you, which deletes your plays, devices, settings and connected accounts.

Only you can leave. Whoever runs the hub can’t do it for you.

---

Next: [Your apps](apps.md), then [Watching](watching.md).
