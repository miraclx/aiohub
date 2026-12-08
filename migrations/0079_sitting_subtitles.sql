-- Sittings (worker/front.ts, note): `subtitles`, the subtitle the version played starts with as the hub chose it by the person's Subtitles,
-- said for Activity's details: the track's language and name, or none and why, then the mode's reason ("English · Full (Always)";
-- front.ts, subtitlePick). Never the file's name or address. Kept and let go with the sitting (180 days). NULL: not known (As the
-- file says, an app that named no version of several, or a sitting from before this).
ALTER TABLE sittings ADD COLUMN subtitles TEXT;
