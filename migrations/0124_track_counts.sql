-- Whether each app played the audio and the subtitle the hub picked for the version it played (worker/tracks.ts; learned:D-AU-2), a day
-- (UTC, the day the sitting began) at a time by hub and app (devices.app, as the requests table names apps). Each sitting counts once in
-- each kind, by its play reports' AudioStreamIndex and SubtitleStreamIndex against the version's pick (versions, `ai` and `si`): followed
-- (the same track), switched (another; for subtitles off against on either way), unsaid (no report of the sitting named it) or nopick
-- (the hub picked nothing to compare: one audio track, no subtitles, the file's own choice, or the version not known); `later`: sittings
-- whose track changed after the first one named. Counts only: never a title, a track, a language or a person. Read by Hub, Playback
-- (api.ts, GET /api/tracks); each sitting's first count lets the hub's days past 35 go, and they go with the hub. Only adds.
CREATE TABLE track_counts (hub TEXT NOT NULL, day TEXT NOT NULL, app TEXT NOT NULL,
  audio_followed INTEGER NOT NULL DEFAULT 0, audio_switched INTEGER NOT NULL DEFAULT 0, audio_unsaid INTEGER NOT NULL DEFAULT 0, audio_nopick INTEGER NOT NULL DEFAULT 0, audio_later INTEGER NOT NULL DEFAULT 0,
  subtitle_followed INTEGER NOT NULL DEFAULT 0, subtitle_switched INTEGER NOT NULL DEFAULT 0, subtitle_unsaid INTEGER NOT NULL DEFAULT 0, subtitle_nopick INTEGER NOT NULL DEFAULT 0, subtitle_later INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (hub, day, app));
-- What a sitting has counted there so far (worker/tracks.ts, Marks: for audio and subtitles, the count it is in and the last index its
-- reports named), so a later report moves or adds to it only when that changes. Written with the sitting by the report that changes it,
-- never by a report of its own; NULL before its first count (and for sittings from before this). Kept and let go with the sitting.
ALTER TABLE sittings ADD COLUMN tracks TEXT;
