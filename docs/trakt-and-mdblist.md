# Trakt and MDBList

Sunday, Jonah, who has kept Trakt for years, connects it under **Accounts** and turns on **Sync**. By the evening, Jonah’s years of
watching fill Jonah’s rows, and at the year’s end, Jonah’s year in review counts all of it.

If you keep track of what you watch on Trakt or MDBList, your hub reads it to fill your Home, and with sync on, writes back what
you watch in your apps.

## Connect

<img alt="Nora’s Trakt card on a phone: connected, Sync on, Sync my watchlist too, See now list and Shared with the hub" src="images/accounts.png" width="300" align="right">

Open **Accounts** on your page. Connecting only reads: your watchlist, your lists and what you watched there fill your rows.
Nothing is written until you turn on **Sync**.

- **Trakt**: press **Connect** and sign in to Trakt. If its card says “Not on this site”, your hub doesn’t offer Trakt.
- **MDBList**: paste your own API key, from [mdblist.com, Preferences, API Access](https://mdblist.com/preferences/). One key per
  person.

Your accounts are yours alone. Your manager can see whether they’re connected, and as whom, and can’t connect, disconnect or
switch anything for you.

**Manage → Disconnect** on a card takes its rows off your apps and stops its sync. Nothing on Trakt or MDBList itself changes, and
connecting Trakt again brings its rows back.

<br clear="right">

## Sync

Sync writes what you watch in your apps to your account, and brings what you watch elsewhere into your apps. It’s off until you
turn it on, from your own page.

What you watched here before sync was on is sent only if you say so: the card says “2 things you’ve watched aren’t on Trakt.”, with
**Show them**, **Add them** and **Not now**.

With Trakt sync on:

- What you watch reaches Trakt as it plays.
- What you watch in other Trakt apps reaches your apps by itself: about every 20 minutes while you’re using them, and about hourly
  otherwise. When many people sync, it comes less often.
- If Trakt is down when you finish something, the finish goes later, dated when it really ended.
- A play you delete on Trakt stays deleted, and an un-watch on Trakt’s site is never followed.

With MDBList sync on, what you do in your apps reaches MDBList, starting with what you watched and saved before.

Each time you turn a sync on, your hub makes your apps and that account match. It only adds.

**Sync my watchlist too**, on the Trakt card, makes titles you add or take off your Trakt watchlist change in your apps as well.
What you save in your apps already reaches Trakt.

**What sync does**, at the foot of **Accounts**, says exactly what goes each way, and **What was synced** lists what went.

Save a film to your watchlist before it’s out, and with notifications on you hear once you can play it: “Arrival Is Now
Available”. Its switch, under **You**, is **A film you saved is out**.

## Your see-now list

Your see-now list holds the few titles you mean to watch next, ahead of the rest of your watchlist. On the Trakt card, **See now
list → Choose** offers your own Trakt lists, each with **Use**, or **Make one called See now**, a private list on your Trakt. Its
titles lead your Watchlist row, in the list’s own order.

Once you start one of its titles, a couple of minutes in or with a tick, it leaves the list by itself, if Trakt sync is on.
Continue Watching or Next Up carry it from there. Add to the list from any Trakt app, and your Home follows.

## Lists shared with the hub

**Shared with the hub**, on the Trakt card, shares any of your Trakt lists, or lists you liked there, with everyone in your hub.
They can then add them to their Home from **+ Add a row**, all as one row named for you (“Shared by Jonah”), or a list as a row of
its own. They see each list’s name and titles, and nothing else of yours.

## Bring your history

Nora watched in Stremio for three years before joining. On the first evening, Nora opens **Accounts → Bring your history**, signs
in to Stremio, and two minutes later Continue Watching picks up where Stremio left off, and Nora’s suggestions skip what Nora has
already seen.

<img alt="Here’s what will come over on a phone, from a Letterboxd file: a switch each for what was watched, the watchlist and ratings, with their counts, one title it couldn’t match with See why, and Bring it over" src="images/bring.png" width="300" align="right">

1. Under **Bring your history**, press **Choose**, and pick where you’re coming from: Stremio, AIOStreams, AIOMetadata, Trakt,
   Letterboxd, or a list of your own as a spreadsheet (CSV) or JSON.
2. For Stremio, sign in. Your password goes from your browser to Stremio alone, and Stremio signs you out again as soon as your
   library is read. If the account has several profiles, choose only the ones that are you. For anything else, the page shows
   where to get the file, then you choose it. Files up to 32 MB.
3. **Here’s what will come over** counts what’s new, with a switch for each kind: what you watched and where you stopped, your
   watchlist, ratings, and shows you stopped. Titles it couldn’t match are listed with the reason, and a film whose name and year
   fit two asks you which.
4. Press **Bring it over**. You can close the page; **Accounts** says when it’s done.

It only adds: for each title the newer of the two wins, so nothing you watched here is lost. What you bring shows in your apps’
Continue Watching and Next Up at once, and your suggestions leave it out. Your Activity and your year in review stay what you
watched here, and nothing goes to Trakt or MDBList. Brought something by mistake? Mark it unwatched in any app.

Still using Trakt? **Connect** it instead, and it keeps up by itself.

<br clear="right">

You bring your own, from your page. Before you join, your manager can bring it with you; after that only you can, and your
manager isn’t told what you brought. If **Bring your history** isn’t on your **Accounts**, your hub needs an update first.

---

Next: [Your apps](apps.md).
