-- Hot query indexes found while the Free plan's daily row-read limit was hit on 22 Dec 2026.
-- Each one backs a statement that was still reading far more rows than it returned (worker/api.ts state and needs,
-- worker/kept.ts writes and prune, worker/front.ts subtitles). Additive only.
CREATE INDEX IF NOT EXISTS subtitles_hub_hour ON subtitles (hub, hour);
CREATE INDEX IF NOT EXISTS fetches_titled_at ON fetches (hub, at, person, device) WHERE title IS NOT NULL;
CREATE INDEX IF NOT EXISTS kept_at ON kept (at);
CREATE INDEX IF NOT EXISTS kept_used ON kept (used);
CREATE INDEX IF NOT EXISTS kept_views ON kept (hub, person, app) WHERE views = 1;
CREATE INDEX IF NOT EXISTS devices_hub_seen ON devices (hub, seen DESC);
CREATE INDEX IF NOT EXISTS requests_people_hub_day ON requests_people (hub, day);
CREATE INDEX IF NOT EXISTS sittings_hub_started ON sittings (hub, started);
