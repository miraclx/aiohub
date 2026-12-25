-- A circle's TVs (worker/api.ts, tvsOf; learned:D-PE-10). Added only.
-- circle_gates.ref: the TV's handle (devices.ref) while it waits at its circle's profile picker, so a TV picked from there again is the
--   same line under Connect; given from a TV's first sign-in to the circle on. '' for gates from before.
-- circle_seen: when each person was last on each circle TV (`tv`: its handle), written as it stops being on them (another profile picked,
--   or back to the picker: worker/front.ts, wasOn). Gone with the TV (signed out of the circle, the circle rotated or deleted), with the
--   person (out of the circle, or of the hub), and after half a year (worker/forget.ts).
-- attempts.tv: for a profile PIN's wrong tries in a circle (worker/front.ts, pinOpens; learned:D-PE-9), the TV the last one was typed on,
--   as its person's own Needs a look names it. '' for every other kind of try.
ALTER TABLE circle_gates ADD COLUMN ref TEXT NOT NULL DEFAULT '';
ALTER TABLE attempts ADD COLUMN tv TEXT NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS circle_seen (hub TEXT NOT NULL, circle TEXT NOT NULL, tv TEXT NOT NULL, person TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (hub, circle, tv, person));
CREATE INDEX IF NOT EXISTS circle_seen_person ON circle_seen (hub, person);
