-- More of what an app does, noted for the lines on Activity like a watchlist tap (front.ts, tapped and marked): `what` says which
-- kind of line it is. 'watchlist' (every row from before): added to or taken off the watchlist, `off` 1 for a removal. 'drop': a
-- show dropped in an app, `off` 1 for un-dropped (`item` is the show's id, whichever of its episodes or seasons the app named).
-- 'clear': something cleared from Continue Watching. Kept and deleted as before.
ALTER TABLE watchlist_taps ADD COLUMN what TEXT NOT NULL DEFAULT 'watchlist';
-- The ledger of drops passed on to Trakt (front.ts, dropped), one row per person and show (`key`: series, then its IMDb id, else
-- tmdb:<id>, as for hearts). 'own': dropped in an app and passed on to Trakt; 'gone': un-dropped in an app and passed on. An un-drop
-- reaches Trakt only for a show whose row says 'own', so a show dropped on Trakt's own site is never un-dropped by an app's Like.
-- `item`: the show's id on their server; `at`: when. Goes with their Trakt connection, the person and the hub.
CREATE TABLE drops (hub TEXT NOT NULL, person TEXT NOT NULL, key TEXT NOT NULL, item TEXT NOT NULL DEFAULT '', state TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (hub, person, key));
