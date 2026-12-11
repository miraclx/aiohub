-- Watching together: who is playing, told (worker/together.ts, nowPlaying; learned:D-WT-1, owner 11 Dec). Added only.
-- `said`: the play last told to everyone in a watch session, as its person, screen, title and film or show (one per line; '' before the
-- first), so only a change of hands or of title says anything.
ALTER TABLE together ADD COLUMN said TEXT NOT NULL DEFAULT '';
