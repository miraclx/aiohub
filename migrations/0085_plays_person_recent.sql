-- A person's latest plays, by the person: what they watched here (worker/rows.ts, HERE, their latest 300), what they started, the
-- plays offered for Trakt, and what they have seen (worker/seen.ts) read these alone. Without it SQLite took plays_recent (hub, updated)
-- for `hub = ? AND person = ? ORDER BY updated DESC LIMIT 300` and stepped over every play of the hub, newest first, until it had 300
-- of theirs: all of the hub's plays for anyone with fewer than 300, twice a For you pick (learned:L-CO-03).
CREATE INDEX plays_person_recent ON plays (hub, person, updated);
