-- Indexes for statements the suite's plan check (tests/plans.mjs; learned:D-CO-3) found reading every row of a hub, by an index
-- keyed by the hub alone, on a table that grows with use. Additive only.
-- One person's watchlist taps, newest first (worker/front.ts, a show's drop; worker/trakt.ts, the titles' names; worker/api.ts,
-- Activity's earlier and earliest for some people): the hub's taps were walked newest first until one was theirs.
CREATE INDEX IF NOT EXISTS watchlist_taps_person ON watchlist_taps (hub, person, at);
-- The last session someone started, for who they last watched with (worker/together.ts, shownTo): the hub's sessions newest first
-- until one was theirs.
CREATE INDEX IF NOT EXISTS together_starter ON together (hub, starter, started);
