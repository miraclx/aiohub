-- A person's kept history (0068, worker/history.ts) is now kept for everyone with a setup of their own, MDBList sync or not (0068 said
-- only for people without it). `counts`: how many of each kind the kept copy holds, as an import takes them in (JSON: playstate, watches,
-- ratings, watchlist, dropped), to check a setup against and to say; none for a copy made before it, until that copy is made again.
ALTER TABLE server_history ADD COLUMN counts TEXT;
