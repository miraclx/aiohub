-- The hour each counted request came in (worker/requests.ts, count; the Today card's pace, learned:D-CO-4): h0 to h23 on each row of
-- `requests`, how much of its `count` came in each UTC hour, added to by the same statement that adds to `count`, so knowing the hour
-- costs no write of its own. Rows from before this are 0 in every hour, and a day whose hours hold less than most of its count is not used for
-- the day's shape. Counts only, as `count` is. Additive only.
ALTER TABLE requests ADD COLUMN h0 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE requests ADD COLUMN h1 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE requests ADD COLUMN h2 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE requests ADD COLUMN h3 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE requests ADD COLUMN h4 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE requests ADD COLUMN h5 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE requests ADD COLUMN h6 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE requests ADD COLUMN h7 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE requests ADD COLUMN h8 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE requests ADD COLUMN h9 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE requests ADD COLUMN h10 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE requests ADD COLUMN h11 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE requests ADD COLUMN h12 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE requests ADD COLUMN h13 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE requests ADD COLUMN h14 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE requests ADD COLUMN h15 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE requests ADD COLUMN h16 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE requests ADD COLUMN h17 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE requests ADD COLUMN h18 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE requests ADD COLUMN h19 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE requests ADD COLUMN h20 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE requests ADD COLUMN h21 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE requests ADD COLUMN h22 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE requests ADD COLUMN h23 INTEGER NOT NULL DEFAULT 0;
-- The hub's last week of rows, read for that shape when the manager's page loads: by hub, not every hub's days.
CREATE INDEX IF NOT EXISTS requests_hub_day ON requests (hub, day);
