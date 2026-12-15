-- Watching together (worker/together.ts; docs/dev/features.md, Watching together; learned:D-WT-1). Added only: nothing before changes.
-- `together`: one session. Who started it and when; when it ended (0 while it runs) and why ('end', 'idle', 'longest', 'backfill'); when a
-- play in it last moved (`moved`), for the 45 minutes with nothing moving; the one play that counts for everyone (`lead_*`: whose, which
-- title, on which device as Activity names it, when last heard, whether it said it stopped); and the titles whose limit note went to the
-- starter (`told`, JSON, one per title a session).
CREATE TABLE together (id TEXT PRIMARY KEY, hub TEXT NOT NULL, starter TEXT NOT NULL, started INTEGER NOT NULL, ended INTEGER NOT NULL DEFAULT 0, why TEXT, moved INTEGER NOT NULL DEFAULT 0,
  lead_person TEXT, lead_item TEXT, lead_on TEXT, lead_at INTEGER NOT NULL DEFAULT 0, lead_stopped INTEGER NOT NULL DEFAULT 0, told TEXT NOT NULL DEFAULT '[]');
CREATE INDEX together_hub ON together (hub, started);
-- Who was asked into a session, and what they said: `joined` when they joined (the starter: when it started), `answered` when they
-- answered at all (Not now: answered, never joined), `left_at` when they left it.
CREATE TABLE together_people (together TEXT NOT NULL, hub TEXT NOT NULL, person TEXT NOT NULL, invited INTEGER NOT NULL, joined INTEGER NOT NULL DEFAULT 0, answered INTEGER NOT NULL DEFAULT 0, left_at INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (together, person));
CREATE INDEX together_people_person ON together_people (hub, person);
-- Each sitting counted together (front.ts, shared and copied): the sitting (hub, person, item, started), its session, and the play it came
-- from (`lead`, `lead_started`: that person's own sitting; for theirs, the same). Activity reads these to say who it was with.
CREATE TABLE together_plays (hub TEXT NOT NULL, person TEXT NOT NULL, item TEXT NOT NULL, started INTEGER NOT NULL, together TEXT NOT NULL, lead TEXT NOT NULL, lead_started INTEGER NOT NULL, PRIMARY KEY (hub, person, item, started));
CREATE INDEX together_plays_session ON together_plays (together, lead, item, lead_started);
