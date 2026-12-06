-- Each person's outcome when their setup is made again (a move to another server, or one its server lost: worker/native.ts, moveHome;
-- worker/history.ts, switchedTo and verify), on their row of server_history (one is made at the switch when there is no copy yet).
-- `switched`: when (milliseconds; 0, never). `carried`: what the new setup took in at the switch: 'old' (the old setup's history), 'copy'
-- (the copy kept here), 'none'. `verified`: when the new setup was seen holding at least as many of each kind as the copy (milliseconds;
-- 0, not yet). `owed` (0069) now means not yet verified, from every switch on; while it is, the setup they were moved away from stays.
ALTER TABLE server_history ADD COLUMN switched INTEGER NOT NULL DEFAULT 0;
ALTER TABLE server_history ADD COLUMN carried TEXT;
ALTER TABLE server_history ADD COLUMN verified INTEGER NOT NULL DEFAULT 0;
