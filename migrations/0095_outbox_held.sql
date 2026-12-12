-- A call Trakt refused for something someone can put right (worker/trakt.ts, HOLDS): 403 the hub's own Trakt app, 423 the person's
-- account locked, 420 a list or the watchlist full. `held`: that status, kept while the call waits; it is never let go after a week,
-- as a call Trakt did not answer is, and goes once Trakt takes it (learned:D-ST-2, amended 12 Dec). NULL for any other call.
ALTER TABLE trakt_outbox ADD COLUMN held INTEGER;
