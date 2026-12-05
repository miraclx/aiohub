-- One background run at a time (worker/index.ts): the `cron` row is each run's lease. `until`: until when it holds the next runs off
-- (unix seconds; 0 once it is let go), `token`: the run that holds it.
ALTER TABLE runs ADD COLUMN until INTEGER NOT NULL DEFAULT 0;
ALTER TABLE runs ADD COLUMN token TEXT;
-- Everyone with a kept copy has a row in kept_people (worker/kept.ts, keep), which the copies due to be made again are read from: one for
-- each who has copies and none yet, as it stands with nothing noted.
INSERT OR IGNORE INTO kept_people (hub, person) SELECT DISTINCT k.hub, k.person FROM kept k JOIN people p ON p.hub = k.hub AND p.id = k.person;
