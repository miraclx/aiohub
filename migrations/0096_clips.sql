-- A clip the hub served in place of a title (worker/front.ts, clipServed; learned:L-MK-03): the gate's version (a pause, a spent daily
-- limit, or watching together's hold) handed to one device for one title. While a row is fresh (CLIP_HOLD from `at`, the clip served or
-- last heard), that device's reports and marks of that title are the clip's: answered, and dropped (clipOwn). By hub, person, the
-- device's sign-in (devices.id) and the title (front.ts, idOf); this person's rows past CLIP_HOLD go as the next is written. Nothing
-- of what anyone watched: only that a clip was handed over, gone within minutes.
CREATE TABLE clips (hub TEXT NOT NULL, person TEXT NOT NULL, device TEXT NOT NULL, item TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (hub, person, device, item)) WITHOUT ROWID;
