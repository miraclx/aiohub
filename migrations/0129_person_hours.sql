-- A person's lead (worker/requests.ts, count; src/data.ts, leadOf; learned:D-CO-7): h0 to h23 on each row of `requests_people`, how much
-- of a person's `count` for the day came in each UTC hour, added to by the same statement that adds to `count` (as `requests` got them in
-- 0118), so their pace now costs no write of its own. Rows from before this are 0 in every hour. Counts only, as `count` is.
-- And `sent` on each sitting: every report its app sent in it, playing or paused, added in the sitting's own update (worker/front.ts,
-- note), so a play's own rate is its reports over its time. 0 for sittings from before this. Additive only.
ALTER TABLE requests_people ADD COLUMN h0 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE requests_people ADD COLUMN h1 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE requests_people ADD COLUMN h2 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE requests_people ADD COLUMN h3 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE requests_people ADD COLUMN h4 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE requests_people ADD COLUMN h5 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE requests_people ADD COLUMN h6 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE requests_people ADD COLUMN h7 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE requests_people ADD COLUMN h8 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE requests_people ADD COLUMN h9 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE requests_people ADD COLUMN h10 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE requests_people ADD COLUMN h11 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE requests_people ADD COLUMN h12 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE requests_people ADD COLUMN h13 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE requests_people ADD COLUMN h14 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE requests_people ADD COLUMN h15 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE requests_people ADD COLUMN h16 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE requests_people ADD COLUMN h17 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE requests_people ADD COLUMN h18 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE requests_people ADD COLUMN h19 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE requests_people ADD COLUMN h20 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE requests_people ADD COLUMN h21 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE requests_people ADD COLUMN h22 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE requests_people ADD COLUMN h23 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE sittings ADD COLUMN sent INTEGER NOT NULL DEFAULT 0;
