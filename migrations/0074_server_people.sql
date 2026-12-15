-- How many people's apps a server failed in a minute (worker/servers.ts), for moving to another server by itself (docs/dev/failover.md):
-- its trigger counts people, not calls, so one person's broken app never moves a hub. One row for each person with a failure on a sure
-- route in a minute some copy of the Worker saw at least two failures in. `mark`: a keyed hash of the hub, server, minute and person,
-- different every minute, so rows can be counted but name nobody and cannot be followed from one minute to the next. Kept eight days.
CREATE TABLE server_people (hub TEXT NOT NULL, server TEXT NOT NULL, minute INTEGER NOT NULL, mark TEXT NOT NULL, PRIMARY KEY (hub, server, minute, mark));
CREATE INDEX server_people_minute ON server_people (minute);
