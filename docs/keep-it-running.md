# Keep it running

Wednesday, 8:45 PM: the Home server everyone is on stops answering, and nobody notices, because Home opens from its saved copy and
films keep playing. Within about three minutes the hub has moved everyone to the backup, their history follows a few minutes later,
and Sam, who runs the hub, reads **Switched Servers** on their phone and puts it away.

## Something’s wrong?

| What you see | What it means | What to do |
|---|---|---|
| **Switched Servers** on your phone | The Home server in use stopped answering, and the hub moved everyone to the backup. | Nothing. When you trust the old server again, drag it back to the top. [Servers and the backup](#servers-and-the-backup) |
| Posters or ticks missing for a few minutes | The hub is moving everyone to the backup. | Nothing. It passes when the move is done. |
| “No other Home server answered, so everyone is still on …” | The Home server in use is down, and no other one on the list passed its check. | Add another server to the list. [Servers and the backup](#servers-and-the-backup) |
| Nothing plays, for anyone | Every Stream server is failing, or the debrid account is, or the hub reached today’s budget, or no source can play. | **Needs a look** says when it’s the servers, the budget, or nothing that can play. When it says none of them, check the debrid account under **Hub → Sources**. [Needs a look](#needs-a-look) |
| “Nothing can play yet. Connect a debrid account under Hub, Sources, or add a source there by its link.” | No debrid account is connected, and no source added by its link is on. | Connect an account, or add a source by its link, under **Hub → Sources**. [Where it plays from](sources.md#debrid-accounts) |
| “Their apps can’t sign in. Check their debrid account and their setup.” | One person’s apps have failed to sign in for half an hour. | Check their debrid account under **Hub → Sources**, then their setup under **Hub → General → Advanced**. [Advanced](#advanced) |
| “Reached today’s limit.” beside someone | They used their daily limit for today. | **Add 10% today**, beside the line. [Needs a look](#needs-a-look) |
| “The hub has used 32,417 of today’s 40,000, with 7,583 left.” | The hub passed 80% of its daily budget. | Nothing, if the day is nearly over. Otherwise **Add 10% today** for the whole hub, or raise the **Daily budget**, before it runs out. [Background work and Today](#background-work-and-today) |
| “The hub reached today’s budget.” | Nothing new plays for anyone until the day starts again. | **Add 10% today** for the whole hub, or raise the **Daily budget**. [Background work and Today](#background-work-and-today) |
| A stream source says “Not finding streams since 2:10 AM” | It stopped answering, or stopped finding streams it found before, two checks in a row. | Nothing, if it comes back: the line goes by itself once it works two checks in a row. Or switch it off under **Hub → Sources**. [Needs a look](#needs-a-look) |
| **Background work** says “Falling behind” | The hub’s jobs are waiting longer than they should to run. | Turn on `RUN_EVERY_MINUTE`. [Background work and Today](#background-work-and-today) |
| Something on a TV looks wrong in the AIOStreams app | The hub’s sleeve no longer fits the app, after an update to the app. | Switch **AIO Sleeve** off under **Hub → General → Sleeve**: every app drops it within about five minutes. [The sleeve](#the-sleeve) |
| “No backup downloaded in 7 days.” | The hub has no recent copy of itself. | **Download a backup**. [Backups and the Hub code](#backups-and-the-hub-code) |
| You can’t sign in to the site | The password is lost. | **Forgot your password?**, with one of your recovery codes. [Backups and the Hub code](#backups-and-the-hub-code) |

Someone in your hub has a problem of their own? [Good to know](good-to-know.md#somethings-wrong) is their list.

## Servers and the backup

<img src="images/servers.png" width="640" alt="Servers: on the Home server list, Lighthouse in use since Harbor stopped answering and Harbor the backup, Ready; on the Stream server list, Harbor in use with Lighthouse Stable as the backup">

Your hub stands on two outside services. The **Home server** (AIOMetadata) gives everyone their Home, posters, title pages and
search. The **Stream server** (AIOStreams) finds what plays. Volunteers run many public ones, and each of them goes down sometimes.
Under **Hub → Status → Servers**, each has a list:

- The top one is in use.
- The first working one below it is the backup. The hub keeps everyone set up there, and the row says how far it has got:
  “Backup · Getting ready: 3 of 5”, then “Backup · Ready”.
- The rest stand by.

The hub checks every listed server once an hour. One that fails twice in a row says “Not answering” and sinks below the first one
under it that passes. A server moves back up only when you drag it.

**+ Add a server**, under each list, offers the public servers with their uptime over the last 30 days, and takes any address. The
hub checks a server before it adds it. **Remove**, in a server’s details, asks first.

Every server can have a name. A public one comes named by the uptime tracker, Lighthouse, say. Your own you can name yourself, Harbor or
Home box, as you add it or later under **Name** in its details, and your name wins over the tracker’s. Its address always shows under
the name, so you can tell which server it is. Everything that mentions the server uses that name: the lines under each list, **Needs a
look** and your notifications. Clear the name and the tracker’s comes back, or the address when the tracker doesn’t list it.

### When the Home server stops

About three minutes after the first failures, everyone is on the backup. Apps stay signed in, because the address they use never
changes. Over the next few minutes each person’s history follows: from the old server if it still answers, or from the copy the
hub keeps, which is at most about half an hour behind.

Meanwhile Home opens from the copy the hub saved, and plays carry on. A poster or a tick can fail until the move is done. Nobody but
you is told. The old server drops down the list with everyone’s setup kept, so you can drag it back to the top when you trust it
again. Dragging it asks first, with **Move everyone now**.

The hub moves only when it’s sure:

1. The apps of at least two people fail to reach the Home server. On a hub of one, that person’s apps are enough. When nobody has
   used the hub for 20 minutes, the hub’s own check is enough.
2. The hub’s own check fails twice, a minute apart. If the hub can reach the server while the apps can’t, nothing moves.
3. The backup passes its check. If it doesn’t, the hub tries the next one down.

### When a Stream server stops

Each time an app asks for a title’s streams, the hub asks the Stream server in use, and if it fails, or says
nothing for 6 seconds, the next one on the list too. The first good answer wins.

### Your debrid account

Every Stream server uses your debrid account, so if it fails, Your library and the torrent sources stop on all of them, and a
source added by its link plays on. To cover the account itself, connect a second one with **+ Connect a debrid account** under
**Hub → Sources**, and move people onto it under **Debrid account**. A second debrid service in your AIOStreams setup covers it
too.

## Needs a look

![Needs a look with two people: Trakt needs Jonah to sign in again, and Theo reached today’s limit, with Add 10% today beside it](images/needs-a-look.png)

**Needs a look**, at the top of **People** and of **Hub → Status**, shows up only when there is something for you to do, and each
line comes with its action. It covers someone’s Trakt or MDBList needing them, an app that isn’t sending someone’s progress, an
app left paused or busy and using up requests, someone whose limit runs out at this pace, someone at their daily limit or leaving the
hub, the hub near or at its daily budget, a stream source in trouble, nothing that can play yet, a server that stopped working, and
a backup that’s overdue.

What puts itself right, such as Trakt asking the hub to wait, stays off it. **Background work** says those instead.

## Your notifications

<img src="images/notifications.png" width="300" align="right" alt="The Notifications card on a phone, turned on here, with a switch for each kind">

Under **Hub → Status → Notifications**, press **Turn on notifications** on each device you want them on. On an iPhone or iPad, add
the hub to your Home Screen first and open it from there.

A notification is titled **Switched Servers** when the hub acted by itself, and **Needs a Look** when it needs you. Each kind has
its own switch on each device. No line is sent again and again, and none says what anyone
watches.

**Also send them to ntfy, Discord, Slack or another address** adds one more place, confirmed with a six-digit code. **Recent**,
below, keeps what the hub sent you in the last 30 days, and says when one reached none of your devices.

<br clear="right">

## Background work and Today

**Background work**, under **Hub → Status**, is everything the hub does by itself. While all is well it’s one line, such as “All 20
jobs on time”, and **Show jobs** lists each job with when it ran and runs next. If it says it’s falling behind, turn on
`RUN_EVERY_MINUTE` ([Site settings](configuration.md)).

<img src="images/today.png" width="640" alt="Today: 1,342 of the hub’s 20,000 used so far, and by each person: Theo at their limit with Add 10% today, then Nora, Jonah and Priya">

**Today** shows what the hub has used so far today, by app and by person. When the day looks set to run past the budget, it says
so early: “At today’s pace, it runs out in about 5 hours.” Its **Daily budget** is the most the hub may use in a day, 20,000
requests to start with. Past 80% of it, **Needs a look** says how much is used, and both it and **Today** offer **Add 10% today**
for the whole hub, right under the hub’s count on **Today**. You get a notification once that day. Once the budget is reached, nothing new plays for anyone until the day starts again at midnight UTC.
[Daily limits](limits.md#daily-limits) has each person’s share.

## Backups and the Hub code

Under **Hub → General**, **Download a backup** saves the whole hub in one file, locked with a passphrase only you know. A new copy
of the site can start from it, with everyone’s sync off. After 7 days without one, **Needs a look** reminds you.

**Your account** holds your **Hub code**, which you sign in with beside your password, and your **Recovery codes**: ten spare keys
for the day you lose your password. **Forgot your password?**, on the sign-in page, takes one of them and a new password. It also
removes your passkeys and signs you out everywhere else.

## The sleeve

<img src="images/sleeve.png" width="300" align="right" alt="Sleeve under Hub, General on a phone: AIO Sleeve switched on, with the release it has, tailored to your screen, and See it">

Under **Hub → General → Sleeve**, every hub starts with **AIO Sleeve** switched on: how the AIOStreams apps signed in to your
hub look ([On a TV](apps.md#on-a-tv)). The page names the release your hub has, with **See it** for its own page. Your hub
carries a copy of one release, and a newer one reaches your apps with the hub’s next update.

A sleeve is a stylesheet plus the few app settings that finish its look, such as the box behind subtitles.
[What it sets](https://aio-sleeve.miraclx.workers.dev/#what-it-sets) lists AIO Sleeve’s. They come and go with the sleeve, and
each person’s own choice in the app wins over them.

Switch it off and the apps show their own look. Then you can hand out **A sleeve of your own**: paste the https address of its
`sleeve.json`, and the hub reads it as you save it, then hands its sheet and its settings to every app.
[Make your own](https://aio-sleeve.miraclx.workers.dev/#make-your-own) shows the file. A stylesheet’s address works too, with no
settings.

- The hub takes the settings that are about how the app looks. Any other is left out, and the page names it as you save.
- The sheet can be up to 100 KB. It also dresses the app’s sign-in screen, so everything it uses has to be inside it, pictures
  and fonts as `data:` addresses. A sheet that loads anything from another address is turned away, with the line that does it.
- Changed the files? **Fetch again** brings the change in. If that fails, the hub keeps handing out the last copy that worked,
  and the page says so.
- **Remove** goes back to the app’s own look.

Whatever you choose, apps show the sheet within about five minutes, and take its settings the next time they open.

<br clear="right">

## Updating

Updating signs nobody out, and the deploy adds any new database tables by itself. Each update comes with a release note on
[Releases](https://github.com/miraclx/aiohub/releases). To hear of each one, press Watch on the repository’s GitHub page, then
Custom and Releases. Every change in detail is in [CHANGELOG.md](../CHANGELOG.md).

### If you set it up from a terminal

```sh
git pull
npm install
npm run build
npm run deploy
```

The setup script wrote your database’s id into `wrangler.jsonc`. If `git pull` stops because of that file, run `git stash`, pull,
then `git stash pop`.

### If you used the button

The button made a repository of your own, and Cloudflare rebuilds your site each time that repository changes. Bring this
repository’s changes into yours:

```sh
git clone https://github.com/<you>/<your repository>
cd <your repository>
git remote add upstream https://github.com/miraclx/aiohub
git pull upstream main
git push
```

Cloudflare then builds and deploys by itself. Next time, only the last two lines are needed.

### Check it worked

Open **Hub → Status → Background work**. Within ten minutes of the deploy, the jobs that run every few minutes show a recent run.

## Advanced

**Hub → General → Advanced** opens the setups behind your hub, on AIOStreams and AIOMetadata themselves: the hub’s own, and each
group’s and person’s. Press **Show** and type your password again, then **Open** on any of them to change by hand what this site
doesn’t offer. Each time you change something on this site, the hub rewrites what it manages in those setups, and leaves anything
else you added there alone.

**Refresh address**, under **Hub → Status**, is for apps that show new rows only after a refresh, which today means Nuvio.
Give it the address of [nuvio-library-refresh](https://github.com/miraclx/nuvio-library-refresh), a separate tool that
refreshes Nuvio, and the hub calls it each time a Home changes.

---

The exact rules: [When a server fails](dev/failover.md).

Next: [Site settings](configuration.md).
