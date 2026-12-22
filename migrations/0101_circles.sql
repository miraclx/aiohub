-- Profile circles: a user-owned set of people in a hub that signs in to an AIOStreams-type app as one gate, with each person
-- picked inside the app. Membership is many-to-many, apart from groups. A gate token is short-lived and has no device row; the
-- person token minted from it carries the circle so the picker can be opened again. A person's 6-12 digit profile PIN is stored
-- hashed and asked only when a circle picker enters or switches to them.
CREATE TABLE circles (hub TEXT NOT NULL, id TEXT NOT NULL, name TEXT NOT NULL, login TEXT NOT NULL, pass TEXT NOT NULL, shown TEXT NOT NULL DEFAULT '', owner TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY (hub, id));
CREATE UNIQUE INDEX circles_login ON circles (hub, login);
CREATE TABLE circle_members (hub TEXT NOT NULL, circle TEXT NOT NULL, person TEXT NOT NULL, joined INTEGER NOT NULL, PRIMARY KEY (hub, circle, person));
CREATE INDEX circle_members_person ON circle_members (hub, person);
CREATE TABLE circle_invites (id TEXT PRIMARY KEY, hub TEXT NOT NULL, circle TEXT NOT NULL, person TEXT NOT NULL, by TEXT NOT NULL, created INTEGER NOT NULL, expires INTEGER NOT NULL);
CREATE UNIQUE INDEX circle_invites_one ON circle_invites (hub, circle, person);
CREATE INDEX circle_invites_person ON circle_invites (hub, person);
CREATE TABLE circle_links (id TEXT PRIMARY KEY, hub TEXT NOT NULL, circle TEXT NOT NULL, created INTEGER NOT NULL);
CREATE INDEX circle_links_circle ON circle_links (hub, circle);
CREATE TABLE circle_gates (id TEXT PRIMARY KEY, hub TEXT NOT NULL, circle TEXT NOT NULL, device TEXT NOT NULL DEFAULT '', app TEXT NOT NULL DEFAULT '', name TEXT NOT NULL DEFAULT '', expires INTEGER NOT NULL, created INTEGER NOT NULL);
CREATE INDEX circle_gates_circle ON circle_gates (hub, circle);
CREATE TABLE person_pins (hub TEXT NOT NULL, person TEXT NOT NULL, pin TEXT NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY (hub, person));
ALTER TABLE devices ADD COLUMN circle TEXT NOT NULL DEFAULT '';
CREATE INDEX devices_circle ON devices (hub, circle);
ALTER TABLE quick ADD COLUMN circle TEXT NOT NULL DEFAULT '';
