-- Watching together: Not me puts their own server back (worker/front.ts, notMe; learned:D-WT-1, owner 11 Dec). Added only.
-- On each sitting counted for someone (together_plays), their own server's word on the title just before the watch session first wrote
-- it for them: `was_played` 1 or 0 (watched or not), `was_at` the spot it kept, in seconds. NULL when not known (rows from before).
ALTER TABLE together_plays ADD COLUMN was_played INTEGER;
ALTER TABLE together_plays ADD COLUMN was_at INTEGER;
