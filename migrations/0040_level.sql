-- Bringing a person's places level (worker/level.ts): once a sync is turned on, or their setup moved to another AIOMetadata server,
-- or MDBList sync went off while Trakt sync stays on, everything watched in one of their places is added to the others, a little
-- each cron run. One row per hub and person.
-- `why`: what started it. `work`: where it has got to (JSON), NULL once it is done. `total` and `done`: titles and episodes to add,
-- and added so far, for the bar on their page. `home`: how many of those are still to go to their own server (the slow one).
-- `at`: when it last ran (or was started), `next`: not before then. `started`, `finished`: when it began and ended.
-- `failing` and `fault`: since when it has not been able to go on, and why, in words their page shows as they are.
CREATE TABLE level (hub TEXT NOT NULL, person TEXT NOT NULL, why TEXT NOT NULL, work TEXT, total INTEGER NOT NULL DEFAULT 0, done INTEGER NOT NULL DEFAULT 0,
  home INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL DEFAULT 0, next INTEGER NOT NULL DEFAULT 0, started INTEGER NOT NULL DEFAULT 0, finished INTEGER,
  failing INTEGER, fault TEXT, PRIMARY KEY (hub, person));
