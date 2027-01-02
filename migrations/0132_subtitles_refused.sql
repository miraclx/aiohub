-- One more of the subtitle counts, by hub, person and hour (front.ts, unfetched): subtitle files an app fetched that came back with
-- no line of a subtitle, OpenSubtitles' add-on's error in its place (cue.ts, refused; learned:D-SS-2), answered as a failure and counted as one
-- the person saw. Counts only, as before.
ALTER TABLE subtitles ADD COLUMN opensubtitles_failed INTEGER NOT NULL DEFAULT 0;
