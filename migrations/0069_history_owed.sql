-- A person's kept history (0068, worker/history.ts) that a setup made again did not take in (the import failed, was refused or was not
-- sent): `owed`, since when it is owed to their setup (milliseconds; 0, not owed). While owed it is not replaced by what their new setup
-- holds; it is sent there again, `tries` times so far in this round of three, not before `retry` (milliseconds). `big`: the bytes of the
-- last copy that was too big to keep (0, none): the copy kept before stays.
ALTER TABLE server_history ADD COLUMN owed INTEGER NOT NULL DEFAULT 0;
ALTER TABLE server_history ADD COLUMN tries INTEGER NOT NULL DEFAULT 0;
ALTER TABLE server_history ADD COLUMN retry INTEGER NOT NULL DEFAULT 0;
ALTER TABLE server_history ADD COLUMN big INTEGER NOT NULL DEFAULT 0;
