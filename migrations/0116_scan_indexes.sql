-- Indexes for the statements the suite's plan check (tests/plans.mjs; learned:D-CO-3) found reading a whole table on every run of
-- them, each by a time or a year no index served. Additive only.
-- Failover's look at the last few minutes' failure marks (worker/failover.ts), every minute: the key (hub, server, minute, mark) was
-- walked whole for its order, all 8 days of marks kept (KEEP_PEOPLE), as the minute index alone needs a row read for each mark.
CREATE INDEX IF NOT EXISTS server_people_lately ON server_people (minute, hub, server);
-- The minute counts' trim (worker/servers.ts), with each minute's count written: every count of the last hour, every time.
CREATE INDEX IF NOT EXISTS server_minutes_minute ON server_minutes (minute);
-- The trouble spans' trim (worker/servers.ts), with each span written.
CREATE INDEX IF NOT EXISTS server_trouble_ended ON server_trouble (ended);
-- The years held on Home (worker/year.ts, yearsOnHome), in every pick's batch: every person's every year, even outside the weeks
-- when one is held (year 0 then). And the year told, and the years gone.
CREATE INDEX IF NOT EXISTS years_year ON years (year);
