-- Every version a sitting started, in order (worker/front.ts, note; learned:D-VR-3): a JSON array, one entry a version, `id` its own id
-- (as `versions` keeps it), `d` the version in brief, `w` where it came from in one word, `t` the seconds into the sitting it started,
-- `p` the position it started at, and on each one left for the next, `e` the position last heard on it. A version started after
-- another is a switch, counted against the one left behind, by its source (worker/found.ts, Hub, Sources) and said on Activity.
-- Written by the report that starts a version, in the statement that writes the sitting anyway; NULL until one is known (and for
-- sittings from before this, whose first version, should they switch, is taken from `version_id`, `version` and `source`). On the
-- sitting, not a table of its own: it is the sitting's, read with it by Activity and Sources, kept and let go with it. Only adds.
ALTER TABLE sittings ADD COLUMN tried TEXT;
