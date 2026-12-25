-- The notifications sent (worker/push.ts, pushTo; worker/failover.ts, send): to whom (the hub, and the person, the manager's '#hub'),
-- what kind and about what (`key`: the line it told, '' for none), what it said, when, and to how many places it went through and how
-- many failed. Internal: no page shows it yet. Kept 30 days (worker/forget.ts).
CREATE TABLE IF NOT EXISTS notes_sent (hub TEXT NOT NULL, person TEXT NOT NULL, kind TEXT NOT NULL, key TEXT NOT NULL DEFAULT '', title TEXT NOT NULL, body TEXT NOT NULL, at INTEGER NOT NULL, delivered INTEGER NOT NULL DEFAULT 0, failed INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS notes_sent_person ON notes_sent (hub, person, at);
CREATE INDEX IF NOT EXISTS notes_sent_at ON notes_sent (at);
