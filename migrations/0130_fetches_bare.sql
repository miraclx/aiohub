-- A file asked for plainly, as a download asks (worker/front.ts, fetched; worker/rows.ts, DOWNLOADED; learned:D-DL-4): `bare`, the time
-- of a read of the title's file with no Range header and no Icy-MetaData, that no read with a Range came within a minute of (a player
-- that opens a file plainly reads it again with a Range within seconds, learned:L-DL-11); 0 when the fetch has none. Starts again with
-- a new fetch. NULL on rows from before this: given their value once, from what the rule they were made under said (rows.ts, keepBare,
-- from the hourly look in forget.ts), so each keeps what it was. A time on the fetch's own row: nothing new about anyone, gone with it.
-- `whole` (0045) is written no more from this.
ALTER TABLE fetches ADD COLUMN bare INTEGER;
