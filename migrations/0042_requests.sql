-- How many requests the Worker answered (worker/requests.ts): an estimate from one request in twenty, kept per UTC day, hub and
-- app, so a hub's manager can be warned on a busy day before the Free plan's daily allowance runs out. Totals only: never who,
-- what was asked or anything watched. `day`: the UTC date (YYYY-MM-DD). `hub`: '' when no hub was known (a sign-in page, an
-- unknown code). `app`: the signed-in device's app (devices.app), 'site' for this site's own pages, 'other' when not known.
-- Days older than eight are deleted; a removed hub's rows stay until then, as today's total for the copy still holds them.
-- Keyed day first, so a day's total and the pruning read only the rows they need.
CREATE TABLE requests (day TEXT NOT NULL, hub TEXT NOT NULL, app TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, hub, app));
-- Set once, the first time a day's estimate passed well over the Free plan's allowance (105,000) while requests were still being
-- answered: the copy is on a bigger plan, and the busy-day warning stops for good. One row at most.
CREATE TABLE requests_plan (id INTEGER PRIMARY KEY CHECK (id = 1), day TEXT NOT NULL, count INTEGER NOT NULL, at INTEGER NOT NULL);
