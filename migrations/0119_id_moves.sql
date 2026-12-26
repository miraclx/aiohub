-- Ids identify, never describe (learned:D-PE-15): people, groups and circles whose id was made from a name are moved once to a short
-- code (worker/idmove.ts). Additive only.
-- `down`: the hub's maintenance switch, until when (unix seconds; 0 off). While it is on, player apps are answered 503 with Retry-After,
-- the site shows "back in a minute", nothing the hub writes on its own runs, and the background work waits (worker/idmove.ts, DOWN).
-- Read with the hub row each request already reads (api.ts, whoIs; front.ts, readHub), never on its own. It lapses by itself, so a move
-- cut short never leaves a hub down for good: each one is either moved whole or untouched, and either kind of id works meanwhile.
ALTER TABLE hubs ADD COLUMN down INTEGER NOT NULL DEFAULT 0;
-- The run's plan, while it runs: each id to move, the one it had (`old`), the one it gets (`new`), when it was planned and moved (0 until
-- it is), and the rows each table held for it before and after (`counts`), so a step cut short and taken again moves it to the same new
-- id. Emptied for the hub at the run's finish: no old id is kept after it (the runner's report and the backup before it are the record).
CREATE TABLE id_moves (hub TEXT NOT NULL, kind TEXT NOT NULL, old TEXT NOT NULL, new TEXT NOT NULL, planned INTEGER NOT NULL, moved INTEGER NOT NULL DEFAULT 0,
  counts TEXT NOT NULL DEFAULT '{}', PRIMARY KEY (hub, kind, old));
CREATE UNIQUE INDEX id_moves_new ON id_moves (hub, kind, new);
