-- How many requests each person's apps made in a UTC day (worker/requests.ts), next to the per-app counts in `requests`, for the
-- daily limit a manager can set under Playback (a person, a group or the hub) and the busy-day warning measured against the hub's
-- own limit. A group's or the hub's total is the sum of its people's rows. Counted exactly while the limit that applies to that
-- person is small and not yet reached, else estimated from one request in twenty, as `requests` is. A count only: never what was
-- asked for or watched. `day`: the UTC date (YYYY-MM-DD). `person`: people.id. Days older than eight are deleted, a removed
-- person's rows with them and a removed hub's with it.
CREATE TABLE requests_people (day TEXT NOT NULL, hub TEXT NOT NULL, person TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, hub, person));
-- The bigger-plan mark is gone: the site's allowance is now said by whoever runs it (DAILY_REQUESTS, worker/util.ts), and a site
-- without one is never warned. Its table (0042, requests_plan) is left in place, unused: migrations only ever add.
