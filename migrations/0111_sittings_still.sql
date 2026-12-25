-- A player saying it plays without moving on (worker/front.ts, note; worker/members.ts, `paused`): since when its noted reports have kept
-- the same position, from the note that first found it there (learned:D-NT-2, as widened 25 Dec: a stuck "playing" report is left as a
-- paused one is). Written with the notes made anyway; the note's own time while it moves, is paused or stopped. 0 for a sitting from
-- before it, which counts as not stuck until its next note.
ALTER TABLE sittings ADD COLUMN still INTEGER NOT NULL DEFAULT 0;
