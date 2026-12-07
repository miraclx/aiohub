-- Sittings (worker/front.ts, note): `version`, the version the app played in that sitting, said in brief for Activity: its
-- resolution and size ("1080p · 12.4 GB"), from what the app was offered (PlaybackInfo: the video track's size, else a resolution
-- named in its label, and its Size), never its file's name or address. Kept and let go with the sitting (180 days). NULL: not known
-- (an app that named no version of several, or a sitting from before this).
ALTER TABLE sittings ADD COLUMN version TEXT;
