-- Lists a person shares with their hub (worker/shared.ts): one of their own Trakt lists, by its Trakt id (`list`), with its name as
-- their Trakt last gave it. `id`: a random id the hub's other people's Homes know it by (shared.<id>), unique within the hub and
-- meaning nothing outside it. Served by reading the list with the sharer's own Trakt login, never shown to anyone. Goes when they
-- stop sharing it, disconnect Trakt, delete the list on Trakt, leave the hub, or the hub is deleted.
CREATE TABLE shared_lists (hub TEXT NOT NULL, person TEXT NOT NULL, list TEXT NOT NULL, id TEXT NOT NULL, name TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (hub, person, list));
CREATE UNIQUE INDEX shared_lists_id ON shared_lists (hub, id);
