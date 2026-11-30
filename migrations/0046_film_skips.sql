-- Skip markers for films, asked of IntroDB when a person's own server has none for a film (worker/skips.ts, front.ts). One row a
-- film, by its IMDb id, the same for everyone: nothing of who asked. `marks`: the markers as JSON, [{type, startMs, endMs}], '[]'
-- for none. `result`: 'found', 'none' or 'failed' (IntroDB did not answer in time, or answered with an error). `until`: when it is
-- asked again (30 days for found, 7 for none, 3 for failed). A row past it is replaced the next time the film is opened.
CREATE TABLE film_skips (film TEXT PRIMARY KEY, marks TEXT NOT NULL, result TEXT NOT NULL, until INTEGER NOT NULL);
