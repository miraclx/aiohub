-- A circle's shared link also has a short join code, shown beside it. The code is rotated with the link and is entered on
-- Connect, so nobody has to match a typed name to a person.
ALTER TABLE circle_links ADD COLUMN code TEXT NOT NULL DEFAULT '';
CREATE INDEX circle_links_code ON circle_links (hub, code);
