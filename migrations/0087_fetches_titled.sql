-- A person's fetches whose title is known, by the person: whether they fetched a title's file here, played or downloaded (worker/native.ts,
-- WHO_PLAYED, each person as their setups are sent; and the same for one person's setup, setupsOf). A file opened and not yet fetched
-- is a row with no title (front.ts, opened) and `at` 0, so by the index SQLite took (fetches_person_at) the look stepped over all of
-- those first: every row of someone who opened titles and fetched none. With this it is one row, or none. Only the rows with a
-- title are in it, written once as a fetch is named (learned:L-CO-03).
CREATE INDEX fetches_titled ON fetches (hub, person) WHERE title IS NOT NULL;
