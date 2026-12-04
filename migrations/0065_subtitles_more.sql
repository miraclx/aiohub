-- Two more counts of what the apps were offered when they asked to play (front.ts, subtitlesOf): whether the first version's own
-- tracks hold a subtitle in one of the person's languages, and whether there were no versions at all. Counts only, as before.
ALTER TABLE subtitles ADD COLUMN itself INTEGER NOT NULL DEFAULT 0;
ALTER TABLE subtitles ADD COLUMN empty INTEGER NOT NULL DEFAULT 0;
