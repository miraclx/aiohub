-- Lists a person shares with their hub (worker/shared.ts): one of their own Trakt lists or one they liked there, by its id as their
-- lists rows know it (`list`: trakt-mine.<Trakt id> or trakt-liked.<Trakt id>), with its name as their Trakt last gave it. `id`: a
-- random id the list is served under for the others (list_shared_<id>), unique within the hub and meaning nothing outside it.
-- `sharer`: a random id for the sharer, the same for each list of theirs, that the others' "Shared by" row goes by (shared-by.<id>).
-- Read with the sharer's own Trakt login, never shown to anyone. Goes when they stop sharing it, disconnect Trakt, the list is
-- deleted or made private on Trakt, they leave the hub, or the hub is deleted.
CREATE TABLE shared_lists (hub TEXT NOT NULL, person TEXT NOT NULL, list TEXT NOT NULL, id TEXT NOT NULL, sharer TEXT NOT NULL, name TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (hub, person, list));
CREATE UNIQUE INDEX shared_lists_id ON shared_lists (hub, id);
CREATE INDEX shared_lists_sharer ON shared_lists (hub, sharer);
