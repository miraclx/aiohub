-- Everyone whose Trakt sync or MDBList sync was already on before bringing places level existed (0040) is brought level once too,
-- as if they had just turned it on: their whole history, not only the last two weeks the regular checks look at (level.ts).
INSERT OR IGNORE INTO level (hub, person, why, work, at, started) SELECT hub, person, 'trakt', '{}', unixepoch(), unixepoch() FROM sync WHERE matching = 1;
INSERT OR IGNORE INTO level (hub, person, why, work, at, started) SELECT p.hub, p.id, 'mdblist', '{}', unixepoch(), unixepoch() FROM people p
  WHERE json_extract(p.data, '$.lists') = 1 AND EXISTS (SELECT 1 FROM secrets s WHERE s.hub = p.hub AND s.owner = p.id AND s.kind = 'mdblist');
