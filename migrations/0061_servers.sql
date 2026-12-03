-- How the two outside servers a hub's apps go through are doing (worker/servers.ts), worked out from the app calls already
-- passing through the hub: no call of its own. Counts and times only: never who asked, what was asked for or anything watched.
-- `server`: 'aiostreams' or 'aiometadata', by the server the call went to.
-- A minute in which one running copy of the Worker saw at least two calls fail, with how many it passed on and how many failed
-- (unix seconds at the minute's start), so the copies' counts for one minute add up. A clean minute writes nothing. Kept an hour.
CREATE TABLE server_minutes (hub TEXT NOT NULL, server TEXT NOT NULL, minute INTEGER NOT NULL, calls INTEGER NOT NULL DEFAULT 0, failed INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (hub, server, minute));
-- A span of trouble: from the start of its first bad minute to the end of its last (unix seconds), how many bad minutes it has,
-- and the calls and failures in them. Kept three days. Both tables go with their hub.
CREATE TABLE server_trouble (hub TEXT NOT NULL, server TEXT NOT NULL, started INTEGER NOT NULL, ended INTEGER NOT NULL, failed INTEGER NOT NULL DEFAULT 0, total INTEGER NOT NULL DEFAULT 0, minutes INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (hub, server, started));
