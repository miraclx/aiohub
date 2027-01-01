-- Where a sitting was heard from, each time that changed, in order (worker/front.ts, note; learned:D-AC-8): a JSON array, one entry
-- a place, `l` the place ("Lagos, NG"), `n` the network's name, `t` the seconds into the sitting it was first heard from there, `p`
-- the position then. The first is where the sitting began; a report from the same place on the same network adds nothing, so most
-- sittings keep one entry. Twelve at most: past that the last entry is replaced, so it always ends where the sitting was last heard.
-- Written in the statement that writes the sitting anyway; NULL for sittings from before this, whose first entry, should they move,
-- is taken from `place` and `net`, which stay the latest as before. On the sitting, as `tried` is (0128): read with it by Activity,
-- kept and let go with it. Only adds.
ALTER TABLE sittings ADD COLUMN wheres TEXT;
