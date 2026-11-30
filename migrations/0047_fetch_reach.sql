-- How far a title's file was read, and how big it is, so Activity can tell a download that finished from one that stopped
-- partway (front.ts, fetched; api.ts, activity). The hub never reads the file itself: each read is answered with a 302, and only
-- its Range header is seen. `furthest`: the furthest byte asked for, the largest range end, or for an open-ended read
-- (`bytes=N-`, or no Range at all) its start N; NULL for a fetch from before this, which keeps saying "downloaded".
-- `open`: the read that set `furthest` was open-ended, so how far it really went is not known. `size`: the file's size in bytes,
-- as the version's Size in a PlaybackInfo, MediaSources or details answer the app was given (kept in rows_cache under
-- 'size:' and the title's id, by hub and person); NULL when no such answer passed through the hub. All three start again when a
-- new fetch does.
ALTER TABLE fetches ADD COLUMN furthest INTEGER;
ALTER TABLE fetches ADD COLUMN open INTEGER NOT NULL DEFAULT 0;
ALTER TABLE fetches ADD COLUMN size INTEGER;
