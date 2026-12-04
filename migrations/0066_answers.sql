-- Answers from outside (TMDB's, FlixPatrol's) by hub and key (worker/source.ts): `id` is the source's name and its id within it, a
-- person's with their id before it ('<person>/<name>:<id>'); `recipe`, the version of what is kept; `at`, when it was made. One row
-- written an answer (WITHOUT ROWID, no other index). They were kept under rows_cache (person '#tmdb') until 4 Dec 2026.
CREATE TABLE answers (hub TEXT NOT NULL, id TEXT NOT NULL, recipe INTEGER NOT NULL, at INTEGER NOT NULL, body TEXT NOT NULL, PRIMARY KEY (hub, id)) WITHOUT ROWID;
