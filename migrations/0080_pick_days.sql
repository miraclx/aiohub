-- One pick pool (worker/foryou.ts; learned:D-PK-1). Each day's picks and every candidate with how it scored, by hub, person and day, so
-- the scoring can be tuned on real days (learned:L-PK-02): a pick again the same day writes over that day's. Kept 60 days (forget.ts).
CREATE TABLE pick_days (hub TEXT NOT NULL, person TEXT NOT NULL, day TEXT NOT NULL, at INTEGER NOT NULL, picks TEXT NOT NULL DEFAULT '{}', pool TEXT NOT NULL DEFAULT '[]', PRIMARY KEY (hub, person, day));
-- The hub's Home gets a fifth pick place, after Top Rated Shows (last where that row is not on it), as a new hub's Home has it (data.ts,
-- defaultRows): the owner's yes, 8 Dec. Only a hub's Home that has pick places and no `for-you-4` (one a manager added stays where it
-- is); every Home following it gets it with it. A person's or a group's own Home keeps its places where they are. A new version, so a
-- page still open with the old Home is refreshed before it saves.
UPDATE hubs SET data = json_set(data, '$.rows', (SELECT json_group_array(json(value)) FROM (
    SELECT value, key * 2 AS at FROM json_each(hubs.data, '$.rows')
    UNION ALL SELECT '{"id":"for-you-4","title":"Picked for you","kind":"Picked for you","source":"Picked daily","origin":"hub","on":true,"core":true}',
      coalesce((SELECT key * 2 + 1 FROM json_each(hubs.data, '$.rows') WHERE json_extract(value, '$.id') = 'top-series'), 1000000)
    ORDER BY at))), version = version + 1
  WHERE json_type(data, '$.rows') = 'array'
    AND EXISTS (SELECT 1 FROM json_each(hubs.data, '$.rows') WHERE json_extract(value, '$.id') GLOB 'for-you-*' OR json_extract(value, '$.id') GLOB 'right-now*')
    AND NOT EXISTS (SELECT 1 FROM json_each(hubs.data, '$.rows') WHERE json_extract(value, '$.id') = 'for-you-4');
