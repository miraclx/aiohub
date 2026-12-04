-- Kept copies of what a person's Home is made of (worker/kept.ts), so a Home is there when the app opens: the last good answer of their
-- own AIOMetadata setup to one request (`ask`, as it reads it, from the app named `app`), with marks where the hub's address and the
-- person's id go. Nothing of the setup's id or address, and no sign-in. By hub and person, and only ever answered to that person.
-- `own`: one of their own lists, only a stand-in. `views`: the libraries. `setup` and `lim`: the setup's version and the content limit
-- it was asked under; `v`: the version of the hub's code. `at`: when it was asked for, `used`: when an app last asked, `doubt`: when an
-- emptier answer first came (all in milliseconds). `titles`: how many libraries. Kept three days; goes with the person and the hub.
CREATE TABLE kept (hub TEXT NOT NULL, person TEXT NOT NULL, id TEXT NOT NULL, ask TEXT NOT NULL, app TEXT NOT NULL, own INTEGER NOT NULL, views INTEGER NOT NULL, setup TEXT NOT NULL, lim TEXT NOT NULL, v INTEGER NOT NULL, at INTEGER NOT NULL, used INTEGER NOT NULL, hash TEXT NOT NULL, titles INTEGER NOT NULL, doubt INTEGER NOT NULL DEFAULT 0, body TEXT NOT NULL, PRIMARY KEY (hub, person, id));
-- What the copies go by, a row a person: `moved`, when something of theirs last moved (watched, marked, saved, dropped, ticked for them),
-- and `void`, when their copies were last let go (both milliseconds); `made` and `setup`, when their copies were last made again behind
-- and under which setup. The row with no person is the hub's: `void` for everyone's, and `stood`, when a copy last stood in for a
-- server that was down (unix seconds). Goes with the person and the hub.
CREATE TABLE kept_people (hub TEXT NOT NULL, person TEXT NOT NULL, moved INTEGER NOT NULL DEFAULT 0, void INTEGER NOT NULL DEFAULT 0, made INTEGER NOT NULL DEFAULT 0, setup TEXT NOT NULL DEFAULT '', stood INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (hub, person));
