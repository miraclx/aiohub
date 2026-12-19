-- When each sitting was last heard playing (learned:D-ON-1). Added only.
-- `played`: the time of the last report that found it playing, or that ended a stretch it played up to (a pause, a stop, within
--   three minutes of its last report: worker/front.ts, note); 0 for one never heard playing (a tick, a player opened paused) and for
--   rows from before. A paused player that has gone quiet gives way once another sitting of its person has played since it was last
--   heard (src/data.ts, movedOn; worker/front.ts, stepOf).
ALTER TABLE sittings ADD COLUMN played INTEGER NOT NULL DEFAULT 0;
