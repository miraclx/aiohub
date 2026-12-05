-- Kept copies (0062, worker/kept.ts) of pages past Home: Continue Watching, Next Up, a title, a show's seasons and episodes. `down`: 1 for
-- such a copy, which only ever stands in while their server is down and is never answered at once; 0 for what a Home is made of.
ALTER TABLE kept ADD COLUMN down INTEGER NOT NULL DEFAULT 0;
-- The hub's row (person ''): `opened`, when such a copy last stood in for a server that was down (unix seconds), as `stood` is for a Home's.
ALTER TABLE kept_people ADD COLUMN opened INTEGER NOT NULL DEFAULT 0;
