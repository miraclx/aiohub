-- Someone who left the hub (worker/api.ts, leave): when they left (unix seconds), 0 while they are in it. While they are away nothing of
-- theirs plays, syncs or is made by the background work (worker/util.ts, stayed), and nothing of theirs is deleted; whoever runs the hub
-- brings them back (back), which sets it to 0 again, or removes them as anyone is removed. A backup carries it (worker/backup.ts).
ALTER TABLE people ADD COLUMN left_at INTEGER NOT NULL DEFAULT 0;
