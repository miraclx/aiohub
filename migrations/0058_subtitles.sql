-- What the apps were offered for subtitles when they asked to play, counted by hub, person and hour (front.ts, subtitlesOf).
-- Counts only: no title, item or track is kept. Kept 90 days.
CREATE TABLE subtitles (hub TEXT NOT NULL, person TEXT NOT NULL, hour INTEGER NOT NULL, asked INTEGER NOT NULL DEFAULT 0, found INTEGER NOT NULL DEFAULT 0, failed INTEGER NOT NULL DEFAULT 0, none INTEGER NOT NULL DEFAULT 0, unlabelled INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (hub, person, hour));
