-- Each person's kept copies counted as they are written (worker/kept.ts): how many and how many bytes, and of those the pages past Home
-- (`down`). Keeping a copy looked at all of that person's copies, in order of use, every time, to let the oldest go past their share:
-- about 400,000 rows read on 7 Dec 2026, nearly always to let none go. With the counts, that look is made only when they are past it.
-- Kept by these triggers, so no statement that writes a copy can leave them behind: a copy written adds to them, one changed or deleted
-- changes them, and a row of kept_people made by anything (it is where a person's copies are counted from: kept.ts) counts from what
-- is there. A copy's size is octet_length(body), as the share was always measured.
ALTER TABLE kept_people ADD COLUMN copies INTEGER NOT NULL DEFAULT 0;
ALTER TABLE kept_people ADD COLUMN bytes INTEGER NOT NULL DEFAULT 0;
ALTER TABLE kept_people ADD COLUMN down_copies INTEGER NOT NULL DEFAULT 0;
ALTER TABLE kept_people ADD COLUMN down_bytes INTEGER NOT NULL DEFAULT 0;
CREATE TRIGGER kept_people_counted AFTER INSERT ON kept_people BEGIN
  UPDATE kept_people SET copies = (SELECT count(*) FROM kept k WHERE k.hub = new.hub AND k.person = new.person),
    bytes = (SELECT coalesce(sum(octet_length(k.body)), 0) FROM kept k WHERE k.hub = new.hub AND k.person = new.person),
    down_copies = (SELECT count(*) FROM kept k WHERE k.hub = new.hub AND k.person = new.person AND k.down = 1),
    down_bytes = (SELECT coalesce(sum(octet_length(k.body)), 0) FROM kept k WHERE k.hub = new.hub AND k.person = new.person AND k.down = 1)
  WHERE hub = new.hub AND person = new.person;
END;
-- (The count first, then the row made if there was none: a row made counts what is there, this copy with it.)
CREATE TRIGGER kept_added AFTER INSERT ON kept BEGIN
  UPDATE kept_people SET copies = copies + 1, bytes = bytes + octet_length(new.body), down_copies = down_copies + (new.down = 1),
    down_bytes = down_bytes + (new.down = 1) * octet_length(new.body) WHERE hub = new.hub AND person = new.person;
  INSERT INTO kept_people (hub, person) SELECT new.hub, new.person WHERE NOT EXISTS (SELECT 1 FROM kept_people WHERE hub = new.hub AND person = new.person);
END;
CREATE TRIGGER kept_changed AFTER UPDATE OF body, down ON kept BEGIN
  UPDATE kept_people SET bytes = bytes - octet_length(old.body) + octet_length(new.body), down_copies = down_copies - (old.down = 1) + (new.down = 1),
    down_bytes = down_bytes - (old.down = 1) * octet_length(old.body) + (new.down = 1) * octet_length(new.body) WHERE hub = new.hub AND person = new.person;
END;
CREATE TRIGGER kept_gone AFTER DELETE ON kept BEGIN
  UPDATE kept_people SET copies = copies - 1, bytes = bytes - octet_length(old.body), down_copies = down_copies - (old.down = 1),
    down_bytes = down_bytes - (old.down = 1) * octet_length(old.body) WHERE hub = old.hub AND person = old.person;
END;
-- Everyone with a copy has a row (as migration 0071 made sure of for people still on a hub; now for any copy), and every row counts
-- what is there now.
INSERT INTO kept_people (hub, person) SELECT DISTINCT hub, person FROM kept WHERE true ON CONFLICT (hub, person) DO NOTHING;
UPDATE kept_people SET copies = (SELECT count(*) FROM kept k WHERE k.hub = kept_people.hub AND k.person = kept_people.person),
  bytes = (SELECT coalesce(sum(octet_length(k.body)), 0) FROM kept k WHERE k.hub = kept_people.hub AND k.person = kept_people.person),
  down_copies = (SELECT count(*) FROM kept k WHERE k.hub = kept_people.hub AND k.person = kept_people.person AND k.down = 1),
  down_bytes = (SELECT coalesce(sum(octet_length(k.body)), 0) FROM kept k WHERE k.hub = kept_people.hub AND k.person = kept_people.person AND k.down = 1);
