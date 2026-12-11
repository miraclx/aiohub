-- Reads of a title's file that go on after the title's last play report (worker/front.ts, fetched; learned:D-DL-2, as widened 11 Dec):
-- an app that reported a play, then kept playing it without sending its progress. `after_at`: the first read since the title's latest
-- report (by that person, on any device, a tick alone not counted), when that report came within this fetch (from ten minutes before
-- its first read); `after_reads`: how many reads since then. Both 0 when the latest read came before a report, or there is no report
-- in this fetch; both start again with a new fetch. Read by rows.ts (PLAYED_ON). Times and counts on the fetch's own row: nothing new
-- about anyone, gone with the fetch.
ALTER TABLE fetches ADD COLUMN after_at INTEGER NOT NULL DEFAULT 0;
ALTER TABLE fetches ADD COLUMN after_reads INTEGER NOT NULL DEFAULT 0;
