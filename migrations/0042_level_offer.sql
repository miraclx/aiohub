-- The offer on a person's Sync card ("N things you've watched aren't on Trakt") is now worked out by bringing their places level
-- (worker/level.ts, offered): everything their home has that Trakt lacks, MDBList's history included while MDBList sync is on.
-- Everyone whose Trakt sync is on and who has not said yes to what they watched before is brought level once more, so theirs is
-- counted that way too. As on its first run it only adds, and nothing from before sync was turned on goes to Trakt without "Add them".
-- One already under way is left as it is: it counts it as it plans.
INSERT INTO level (hub, person, why, work, at, started) SELECT y.hub, y.person, 'trakt', '{}', unixepoch(), unixepoch() FROM sync y
  WHERE y.matching = 1 AND y.earlier = 0 AND EXISTS (SELECT 1 FROM secrets s WHERE s.hub = y.hub AND s.owner = y.person AND s.kind = 'trakt-scrobble')
  ON CONFLICT (hub, person) DO UPDATE SET why = 'trakt', work = '{}', total = 0, done = 0, home = 0, at = unixepoch(), next = 0, started = unixepoch(),
  finished = NULL, failing = NULL, fault = NULL WHERE level.work IS NULL;
