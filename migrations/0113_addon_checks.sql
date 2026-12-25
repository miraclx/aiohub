-- Each stream source added by link, as its last check found it (worker/addons.ts; learned:D-AD-2): the latest state alone, no history.
-- `addon`: the source's id in the hub's list (custom-<hash>), never its link. `link`: a short hash of its link, so a new one (Configure)
-- starts its run of checks again; never the link itself. `at`: when it was last checked. `state`: 'ok' (it answered with streams, or
-- serves nothing the check asks for), 'none' (it answered with no streams for the check's title and never had any for it: no problem),
-- 'failed' (no answer, an error status, or an answer that is not JSON), 'empty' (it answered with no streams where its last good answer
-- had some). `n`: problem checks in a row, `since` the first of them; two in a row is trouble. `reason`: the source's own words for it,
-- trimmed and cut short. `had`: its last good answer had streams. `told`: when this run of trouble was told to whoever runs the hub.
CREATE TABLE IF NOT EXISTS addon_checks (hub TEXT NOT NULL, addon TEXT NOT NULL, link TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL, state TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, since INTEGER, reason TEXT, had INTEGER NOT NULL DEFAULT 0, told INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (hub, addon));
