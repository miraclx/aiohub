-- What each Home listed, and what was opened and started from it (worker/shown.ts, worker/credits.ts; learned:D-RC-1). Every row is a
-- person's, by hub and person; a screen is the sign-in a device has here (devices.ref), never the id a device sends; a row is the
-- library id the apps know it by (kept.ts, viewId), never an address. Each goes with the person (worker/api.ts, the removal) and the
-- hub, and after its keep (worker/forget.ts): shown_lists, shown and opens 30 days, credits 180, row_days 400. Only adds tables.

-- A list a row (or another way, below) showed someone on a day, once: its first titles (tags, 'm27205' or 's1396', at most 20) by a hash of them.
CREATE TABLE shown_lists (hub TEXT NOT NULL, person TEXT NOT NULL, day TEXT NOT NULL, list TEXT NOT NULL, row TEXT NOT NULL, titles TEXT NOT NULL, PRIMARY KEY (hub, person, day, list));
CREATE INDEX shown_lists_day ON shown_lists (hub, day);
-- Each row a screen listed on a day (or another way to titles, by its name in place of the row: 'search', 'continue', 'similar',
-- 'person', 'browse'; shown.ts, wayOf): the list it showed, when first and last, how many loads, and the furthest page asked for
-- (StartIndex). Written at most every 30 minutes for one screen, row and list (a running copy's memory: shown.ts).
CREATE TABLE shown (hub TEXT NOT NULL, person TEXT NOT NULL, day TEXT NOT NULL, screen TEXT NOT NULL, row TEXT NOT NULL, list TEXT NOT NULL, first INTEGER NOT NULL, last INTEGER NOT NULL, loads INTEGER NOT NULL DEFAULT 1, deepest INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (hub, person, day, screen, row, list));
CREATE INDEX shown_day ON shown (hub, day);
-- A title's page opened on a screen (its tag), once in 30 minutes.
CREATE TABLE opens (hub TEXT NOT NULL, person TEXT NOT NULL, screen TEXT NOT NULL, title TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (hub, person, at, title, screen));
CREATE INDEX opens_at ON opens (hub, at);
-- What a start of something new is owed to, worked out nightly (event: when it began, as text): how they got to it (how: 'row',
-- 'search', 'continue', 'similar', 'person', 'browse' or 'unknown', by what the hub heard listed it last), whether a recommender could
-- have offered it (scored: not a search or a continuation), the row that listed it and that row's kind (family), the title's place in
-- it, every row or way that listed it (candidates), which rule found it, and how many other people in the hub had sat down to it in
-- the 14 days before (others).
CREATE TABLE credits (hub TEXT NOT NULL, person TEXT NOT NULL, title TEXT NOT NULL, event TEXT NOT NULL, at INTEGER NOT NULL, day TEXT NOT NULL, how TEXT NOT NULL DEFAULT 'unknown', scored INTEGER NOT NULL DEFAULT 1, row TEXT NOT NULL, family TEXT NOT NULL, position INTEGER NOT NULL DEFAULT 0, candidates TEXT NOT NULL DEFAULT '[]', rule TEXT NOT NULL, others INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (hub, person, title, event));
CREATE INDEX credits_day ON credits (hub, day);
-- Each row's day for each person: loads, opens of its titles, credited starts, by the row and its kind, kept 400 days.
CREATE TABLE row_days (hub TEXT NOT NULL, person TEXT NOT NULL, day TEXT NOT NULL, row TEXT NOT NULL, family TEXT NOT NULL, loads INTEGER NOT NULL DEFAULT 0, opens INTEGER NOT NULL DEFAULT 0, starts INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (hub, person, day, row));
CREATE INDEX row_days_day ON row_days (hub, day);
