-- More for one person today (worker/requests.ts; the manager's Add 10% today, worker/api.ts): requests added to the daily limit that applies
-- to them, on their row for the UTC day, so it goes by itself at 00:00 UTC with the day's count. A count only, as `count` is.
ALTER TABLE requests_people ADD COLUMN extra INTEGER NOT NULL DEFAULT 0;
