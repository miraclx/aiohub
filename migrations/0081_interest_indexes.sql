-- What reads a fetch as interest (worker/rows.ts, interestRule) reads by these, not by every row of a person or a hub. Measured on prod,
-- 7 Dec 2026: the fetches statements read about 1,000,000 rows of the day's 2,910,000, nearly all of it the two checks each fetch makes.
-- - A sitting of the same title around a fetch (UNHEARD): by the title as a fetch names it (lower case, no dashes). The CAST is there
--   because an expression has no affinity and fetches.item has TEXT's, and SQLite only uses an index on an expression for a comparison
--   of the same affinity: the rule compares the same CAST, which is the same text.
-- - The same device's player opened around it (OPENED): by device and when.
-- - A person's fetches, and a hub's, since a time (downloadsOf, Activity, the silent apps of Needs a look).
CREATE INDEX sittings_title ON sittings (hub, person, CAST(replace(lower(item), '-', '') AS TEXT), started);
CREATE INDEX fetches_opened ON fetches (hub, person, device, opened);
CREATE INDEX fetches_person_at ON fetches (hub, person, at);
CREATE INDEX fetches_at ON fetches (hub, at);
