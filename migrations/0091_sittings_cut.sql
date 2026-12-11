-- Watching together: an Activity entry names exactly who was there for that stretch (learned:D-WT-1, amended 11 Dec). Added only.
-- `cut`: when a sitting counted in a watch session was closed because who was there changed (someone left, or the session ended), 0 if
-- never. A cut sitting is never carried on: the play going on becomes a sitting of its own (worker/front.ts, note).
-- `follows`: on that next sitting, the `started` of the one it carries on from (0: none), so what was played across the cut is still
-- one play for Trakt's "too little played to count" (worker/trakt.ts, briefRun).
ALTER TABLE sittings ADD COLUMN cut INTEGER NOT NULL DEFAULT 0;
ALTER TABLE sittings ADD COLUMN follows INTEGER NOT NULL DEFAULT 0;
