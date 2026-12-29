-- What each person got when they opened a title to play it (worker/servers.ts, OPENS; learned:D-AD-5, amended 29 Dec 2026), a day (UTC,
-- the day of the open's first ask) at a time by hub and app (devices.app, as track_counts names apps). An open is one person asking for
-- one title's versions (PlaybackInfo through their own AIOMetadata setup), with their asks for the same title within 10 minutes the same
-- open. `opens`: how many; `found`: versions came back on the first ask; `retried`: only on a later ask in those 10 minutes (the first
-- found none, or failed); the rest never found any. `played`: opens where the app reported playing it within those 10 minutes.
-- `found_ms`: the milliseconds from each open's first ask until the first answer with versions, summed over found and retried;
-- `play_ms`: from the first ask until the play began, summed over played. Counts only: never a title, a person or an answer. Each
-- open's first write lets the hub's days past 35 go, and they go with the hub. Only adds a table.
CREATE TABLE open_counts (hub TEXT NOT NULL, day TEXT NOT NULL, app TEXT NOT NULL, opens INTEGER NOT NULL DEFAULT 0, found INTEGER NOT NULL DEFAULT 0, retried INTEGER NOT NULL DEFAULT 0,
  played INTEGER NOT NULL DEFAULT 0, found_ms INTEGER NOT NULL DEFAULT 0, play_ms INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (hub, day, app));
-- Of the lookups counted (stream_counts `asked`, source_counts `asked`), how many found versions only on a later ask in the same 10
-- minutes (the count was moved from failed or none to found, or for a source to had): the window still counts as found; this says it
-- needed a second try. Only adds.
ALTER TABLE stream_counts ADD COLUMN retried INTEGER NOT NULL DEFAULT 0;
ALTER TABLE source_counts ADD COLUMN retried INTEGER NOT NULL DEFAULT 0;
