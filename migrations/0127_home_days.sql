-- The order each person's Home was given each day (learned:D-RC-2): the rows sent to their setup, top to bottom, by the site's row id
-- (a daily row's place with the kind of its pick; a list of their own as 'list'), and how many. Never a title or a name. Written by the
-- setups sync where it differs from the day's note, the day before's carried to a day with none by the night's measuring
-- (worker/native.ts, homeOrder; worker/credits.ts). Kept 400 days, beside each row's daily totals (row_days); gone with the person or
-- the hub; not in a backup.
CREATE TABLE home_days (hub TEXT NOT NULL, person TEXT NOT NULL, day TEXT NOT NULL, rows TEXT NOT NULL, count INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (hub, person, day));
CREATE INDEX home_days_day ON home_days (hub, day);
-- Each hub's day of new titles started, by how they were found (worker/credits.ts): from a Home row, Continue Watching or Next Up, a
-- search, another way in an app (More like this, a person's, genre's or studio's page), or a way the hub did not hear. Counts only,
-- never who or what. The headline of how good Home is: the share from Home against search. Kept 400 days; gone with the hub.
CREATE TABLE start_days (hub TEXT NOT NULL, day TEXT NOT NULL, starts INTEGER NOT NULL DEFAULT 0, home INTEGER NOT NULL DEFAULT 0, continued INTEGER NOT NULL DEFAULT 0, searched INTEGER NOT NULL DEFAULT 0, elsewhere INTEGER NOT NULL DEFAULT 0, unknown INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (hub, day));
