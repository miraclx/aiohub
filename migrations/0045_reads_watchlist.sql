-- How a title's file was read (front.ts, fetched), for telling a download from a player getting ready to play (rows.ts,
-- downloadRule). `reads`: how many reads of the file this fetch took, counted until it is known to be a download (then it may stop
-- short of the real count); 0 for a fetch from before this, which keeps the earlier rule. `whole`: one of them read from the start
-- of the file and was no small peek (no Range, `bytes=0-`, or `bytes=0-N` of 8 MB or more). Both start again when a new fetch does.
ALTER TABLE fetches ADD COLUMN reads INTEGER NOT NULL DEFAULT 0;
ALTER TABLE fetches ADD COLUMN whole INTEGER NOT NULL DEFAULT 0;
-- A title added to or taken off someone's watchlist in one of their apps (front.ts, tapped), once their own server took it: one row
-- per tap, for the watchlist lines on Activity (api.ts). Noted for everyone, whatever their switches; never the hub's own changes to
-- their server (hearts.ts goes straight there). `off`: 1 for a removal. `item`: the title's id in lower case with no dashes, as
-- for fetches; `title`, `detail`, `art` and `kind` (the server's Type) as their server named it, NULL title when it did not.
-- `device`, `place`, `net` as for fetches. Deleted after half a year, with the person, and with the hub.
CREATE TABLE watchlist_taps (hub TEXT NOT NULL, person TEXT NOT NULL, item TEXT NOT NULL, at INTEGER NOT NULL, off INTEGER NOT NULL DEFAULT 0,
  title TEXT, detail TEXT NOT NULL DEFAULT '', art TEXT NOT NULL DEFAULT '', kind TEXT NOT NULL DEFAULT '', device TEXT NOT NULL DEFAULT '', place TEXT NOT NULL DEFAULT '', net TEXT NOT NULL DEFAULT '');
CREATE INDEX watchlist_taps_recent ON watchlist_taps (hub, at);
