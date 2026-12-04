-- A player left paused (worker/front.ts, note): how many reports it has made since the pause began, and about how many of those came in
-- the last quarter hour (fading), so one that goes on using up requests is told from one that only wakes now and then. Counts only,
-- written with the notes made anyway; both are 0 while it is not paused.
ALTER TABLE sittings ADD COLUMN reports INTEGER NOT NULL DEFAULT 0;
ALTER TABLE sittings ADD COLUMN pace REAL NOT NULL DEFAULT 0;
