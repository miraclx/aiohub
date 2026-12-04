-- A copy of a person's history on their own AIOMetadata setup (worker/history.ts): what they watched, where they paused, saved, dropped
-- and rated, as AIOMetadata exports it, compressed and locked with the copy's own key for this hub and person. Only for people without
-- MDBList sync, one row a person, replaced, never added to; used only to put it back when their setup has to be made again, and never
-- sent anywhere else. `at`: when the copy was asked for (milliseconds; 0, none yet); `hash`: of what it holds, so the same history is
-- not written again; `size`: its bytes before compressing; `body`: none when too big to keep; `tried`: when the last try that got no
-- answer was made (milliseconds). Goes with the person and the hub.
CREATE TABLE server_history (hub TEXT NOT NULL, person TEXT NOT NULL, at INTEGER NOT NULL DEFAULT 0, hash TEXT NOT NULL DEFAULT '', size INTEGER NOT NULL DEFAULT 0, body BLOB, tried INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (hub, person));
-- When something of theirs last changed (worker/kept.ts, moved): watched, ticked, saved, dropped, rated, from an app or by the hub. Not
-- a save of their setup, which `moved` counts too (milliseconds).
ALTER TABLE kept_people ADD COLUMN changed INTEGER NOT NULL DEFAULT 0;
