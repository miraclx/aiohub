-- What is known of each version a person was offered of a title (worker/front.ts, offered; learned:D-VR-2): one row a person and title,
-- by hub, the versions in it by their own stable id (AIOMetadata's `aiostreams.id`, else the server's Id), each as the hub saw it:
-- `items` {v: {<id>: {d, s, r, u, w, by, a, k, f}}, ids, t, one}. `d` the version in brief ("1080p · 12.4 GB"), `s` its size in bytes,
-- `r` its length in seconds, `u` the subtitle it starts with for them, said; from AIOStreams' own answer (worker/streams.ts, heard): `w`
-- where it comes from in one word (the addon that found it, else the service's name), `by` the service's id, `a` the addon's name, `k` its type
-- (debrid, http, usenet...); `f` when it was first offered. `ids`: a server Id an app may name that is not the version's own id (the
-- title's id, which AIOMetadata gives its first version), to its own. `t`: the title's id as the app asked; `one`: the version, when
-- the latest answer held one alone. Never a file's name or address. `at`: when it was last written; gone after 30 days (worker/forget.ts),
-- with the person, and with the hub.
CREATE TABLE IF NOT EXISTS versions (hub TEXT NOT NULL, person TEXT NOT NULL, item TEXT NOT NULL, at INTEGER NOT NULL, items TEXT NOT NULL, PRIMARY KEY (hub, person, item)) WITHOUT ROWID;
-- By when each was last written, for the daily clearing of those past 30 days (worker/forget.ts), which would read the whole table
-- without it (tests/plans.mjs).
CREATE INDEX IF NOT EXISTS versions_at ON versions (at);
-- Sittings (worker/front.ts, note): `version_id`, the stable id of the version played (as `versions` keeps it), and `source`, where it
-- came from in one word, for Activity beside the version in brief ("1080p · 706 MB · Torrentio"). Kept and let go with the sitting (180
-- days). NULL: not known (no version named and several offered, nothing heard of where it came from, or a sitting from before this).
ALTER TABLE sittings ADD COLUMN version_id TEXT;
ALTER TABLE sittings ADD COLUMN source TEXT;
-- Downloads (worker/front.ts, fetched): `source`, where the version fetched came from, in one word, as a sitting's (above).
ALTER TABLE fetches ADD COLUMN source TEXT;
