-- Each person's sittings by the app that sent them (learned:L-CO-05). An app that stopped reporting (worker/api.ts, silentQuery) is
-- asked when it last sent a report: by the hub's sittings newest first (sittings_recent) that walked every sitting of the hub for an app
-- that never sent one, twice a look, on every Status page, member's page and Needs a look (27 Dec 2026: 1,840 rows a look on prod, a
-- quarter of the day's reads). By this index it reads that app's own sittings alone. Written once a sitting, as it is made: a report
-- changes no column of it. Additive only.
CREATE INDEX IF NOT EXISTS sittings_device ON sittings (hub, person, device);
