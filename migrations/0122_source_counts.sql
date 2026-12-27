-- What each stream source did on the lookups of a title's versions made through the hub (worker/streams.ts, SOURCE_COUNTS;
-- learned:D-AD-5), a day (UTC) at a time by hub and source (the id Hub, Sources lists it by): on how many it was asked (on for whoever
-- looked), had at least one version in AIOStreams' answer, failed (AIOStreams said so in an error stream naming it), or was said to have
-- timed out (late). Counts only: never a title, a person, an error's words or a link. Read by Hub, Sources (worker/found.ts); each
-- lookup's write lets the hub's days past 35 go, and they go with the hub. Only adds a table.
CREATE TABLE source_counts (hub TEXT NOT NULL, day TEXT NOT NULL, source TEXT NOT NULL, asked INTEGER NOT NULL DEFAULT 0, had INTEGER NOT NULL DEFAULT 0, failed INTEGER NOT NULL DEFAULT 0, late INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (hub, day, source));
