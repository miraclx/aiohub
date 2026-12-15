-- Site sign-ins recorded (docs/dev/features.md, People and limits; PRIVACY.md, Sign-in): when each began, when it was last used (written at
-- most once an hour: worker/api.ts, whoIs), a short label of the browser and device it is on ("Safari on iPhone", never the whole user
-- agent and never an address), and whether the page said it was opened as an installed app. Sign-ins from before this: begun and last
-- used when they were made (a sign-in lasts 30 days from then); their label is filled in the next time they are used.
ALTER TABLE sessions ADD COLUMN started INTEGER NOT NULL DEFAULT 0;
ALTER TABLE sessions ADD COLUMN used INTEGER NOT NULL DEFAULT 0;
ALTER TABLE sessions ADD COLUMN label TEXT NOT NULL DEFAULT '';
ALTER TABLE sessions ADD COLUMN app INTEGER NOT NULL DEFAULT 0;
UPDATE sessions SET started = expires - 2592000, used = expires - 2592000;
CREATE INDEX sessions_person ON sessions (hub, person);
CREATE INDEX sessions_account ON sessions (account);
-- Web Push (worker/push.ts): a device's notifications, one per site sign-in, for the hub and person (the manager's: '#hub') it signed in
-- as. `value`: the browser's push address and its two keys, sealed (the address is a capability); `ref`: a hash of the address, so the
-- same device signed in twice is told once; `off`: the kinds a member turned off on this device (src/data.ts, MEMBER_KINDS), a JSON list;
-- `sent` and `result`: when the last notification was sent to it and how its push service answered ('ok', '4xx', '5xx', 'none'), for the
-- Notifications card. A sign-in that ends takes its device's notifications with it (the trigger, below).
CREATE TABLE pushes (session TEXT PRIMARY KEY, hub TEXT NOT NULL, person TEXT NOT NULL, ref TEXT NOT NULL, value TEXT NOT NULL, made INTEGER NOT NULL, off TEXT NOT NULL DEFAULT '[]', sent INTEGER NOT NULL DEFAULT 0, result TEXT);
CREATE INDEX pushes_hub ON pushes (hub, person);
CREATE TRIGGER sessions_pushes AFTER DELETE ON sessions BEGIN DELETE FROM pushes WHERE session = OLD.id; END;
