-- A year in review (worker/year.ts; docs/dev/features.md, Your year; learned:D-YR-1). Added only: nothing before changes.
-- One row per hub, person and year. `trakt`: what was read of their Trakt history for that year, kept short (each play's Trakt id, when,
-- which title, season and episode, and its length), so it is read once and topped up after; '' without Trakt. `reading`: a read of it is
-- under way, a few pages a run. `facts`: the year as their page shows it (src/data.ts, YearFacts), '' until first worked out; `at`, when.
-- `frozen`: worked out after the year ended, so it is kept as it was. `rest`: not tried again before then (Trakt did not answer).
-- `told`: when the one notification about it was sent (0: not yet; -1: looked at, nothing to tell).
-- Gone at the end of January after the year (worker/forget.ts), with the person, and with their Trakt when it is disconnected. Not in a
-- backup (worker/backup.ts, PLACES): worked out again from the plays in it and their Trakt history, read again once Trakt is connected again.
CREATE TABLE years (hub TEXT NOT NULL, person TEXT NOT NULL, year INTEGER NOT NULL, trakt TEXT NOT NULL DEFAULT '', reading INTEGER NOT NULL DEFAULT 0,
  facts TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL DEFAULT 0, frozen INTEGER NOT NULL DEFAULT 0, rest INTEGER NOT NULL DEFAULT 0, told INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (hub, person, year));
