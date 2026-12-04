-- What came back when a title was asked to play through someone's own AIOMetadata setup, whose versions are AIOStreams' (worker/servers.ts,
-- streamed), a day (UTC) at a time by hub: how many were asked, how many came back with none because AIOStreams failed (AIOMetadata said
-- so, or a title someone here has played came back empty), and how many came back empty for a title nobody here has played (it may
-- truly have none). Counts only, never what was asked; kept two weeks, and goes with its hub.
CREATE TABLE stream_counts (hub TEXT NOT NULL, day TEXT NOT NULL, asked INTEGER NOT NULL DEFAULT 0, failed INTEGER NOT NULL DEFAULT 0, none INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (hub, day));
