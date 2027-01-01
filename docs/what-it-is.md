# What AIOHub is

AIOHub is your own streaming service, for a family or a group of friends. Each person signs in from the app they already like and
finds their own Home, history and recommendations, and one person runs it all from a small website.

Sam, who runs the hub, had had enough of one shared login, with everyone’s shows tangled in one Continue Watching. By Saturday
evening Nora, Theo, Jonah and Priya each had a Home of their own.

## Everyone gets their own

<img src="images/landing-app-home.png" width="300" align="right" alt="Home in the AIOStreams app, with the hub’s own rows: Before Dune: Part Three, and Before Avengers: Doomsday">

Each person has their own sign-in, Home, history and Trakt. Nora finishes a film at lunch, and within seconds a new row says
“Because you watched Arrival”. Theo, who is ten, sees only titles rated for kids, for about two hours a day.

- Rows picked for each person every day, each saying why it’s there: [Your Home](your-home.md).
- Watched means the same everywhere: in every row, in every app, and on your Trakt if you use it:
  [Press play](playing.md#what-counts-as-watched-and-your-history) and [Trakt and MDBList](trakt-and-mdblist.md).
- Two homes apart, Jonah and Priya watch the same film, and it counts for both: [Watch together](watching-together.md).

<br clear="right">

## Bring your own app

Any Jellyfin app signs in: Odin, Strand, Nuvio, the AIOStreams apps, or a browser, on a phone, a computer or a TV. There is nothing
else to install. A TV signs in with a code you approve from your phone.

The living-room TV signs in once for the whole house and asks who’s watching. That’s a circle: each person picks their own profile
and keeps their own Home and history.

<img src="images/aio-sleeve-profiles.jpg" width="640" alt="A TV asking Who’s watching?, with four profiles: Nora, Theo with a lock for their PIN, Ada, and Family TV">

[Your apps](apps.md) · [Your first day](first-day.md) · [A screen you share](shared-screen.md)

## It stays up

On Wednesday at 8:45 PM the Home server everyone is on goes quiet. Home keeps opening from its saved copy and films keep playing,
and within about three minutes the hub has moved everyone to the backup. Nobody signs in again.

<img src="images/failover.png" width="640" alt="The Home server card after the move: Lighthouse in use since 8:48 PM, when Harbor stopped answering, Harbor the backup, and history brought over for 4 people">

If a Stream server fails, the next one is asked on the same request.

[Servers and the backup](keep-it-running.md#servers-and-the-backup)

## What you need and what it costs

The people in a hub need only an app. To run one, you need:

- A debrid account: a paid service that fetches films and shows and streams them to your apps. TorBox, Real-Debrid, AllDebrid,
  Premiumize, Debrid-Link or EasyDebrid. Or a source added by its link.
- A free Cloudflare account, where your hub runs, and for the one-click setup, a GitHub or GitLab account, which keeps your
  copy of its code.
- A free TMDB key, for what the hub knows about titles.
- A Home server and a Stream server: public ones that volunteers run, or your own. You choose them as you set up.

The debrid account is the only thing you pay for, if you have one. [What it costs](setup.md#what-it-costs) has the numbers, and
[Run your own](setup.md) sets it up.

## How it fits together

Your hub is one small website on your own account, at its own address. Sam is its manager and runs it from there. Everyone else has
a page of their own on it, and their apps sign in to it as they would to a Jellyfin server. People are in groups, such as Family and
Friends, and settings pass from the hub to a group and from a group to a person, until someone changes them.

Behind the hub stand two servers:

- The Home server (AIOMetadata) gives everyone their Home, posters, title pages and search. The hub keeps a setup there for each
  person and keeps it matching what is chosen on the site.
- The Stream server (AIOStreams) finds what plays, from your debrid account and the sources you add.

Video goes straight from the debrid service or source to the app, never through the hub. Trakt and MDBList belong to each person,
and sync only once they turn it on. [Who sees what](who-sees-what.md) says what the manager can see.

---

Next: [Run your own](setup.md), or try the [preview](https://aiohub.pages.dev/preview/) first. [Why I built this](why.md) is its maker’s
story.
