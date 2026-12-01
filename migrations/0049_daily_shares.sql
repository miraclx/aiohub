-- The daily limit becomes a share of the hub's daily budget (worker/requests.ts): `dailyShare`, a whole percent in steps of 5
-- (0: no limit, set on purpose), on the hub's defaults, a group's settings or a person's, in place of `dailyLimit`, a number of
-- requests a day. The budget is the site's allowance (DAILY_REQUESTS) or the hub's own `budget`, whichever is smaller.
-- A hub with a number set anywhere gets a budget of the largest of them, and each number N becomes the share N / budget, rounded
-- to 5% and kept between 5% and 100%: the largest comes out exact, and so does any other that is a multiple of 5% of it. A 0 stays
-- 0 (no limit). The rows changed get a new version, so a page still open with the old settings is refreshed before it saves.
UPDATE hubs SET data = json_set(data, '$.budget', b.n), version = version + 1
  FROM (SELECT hub, max(n) AS n FROM (
    SELECT id AS hub, json_extract(data, '$.defaults.dailyLimit') AS n FROM hubs
    UNION ALL SELECT hub, json_extract(data, '$.settings.dailyLimit') FROM groups
    UNION ALL SELECT hub, json_extract(data, '$.settings.dailyLimit') FROM people) WHERE n > 0 GROUP BY hub) AS b
  WHERE b.hub = hubs.id AND coalesce(json_extract(hubs.data, '$.budget'), 0) = 0;
UPDATE hubs SET data = json_remove(json_set(data, '$.defaults.dailyShare', CASE WHEN json_extract(data, '$.defaults.dailyLimit') > 0
    THEN min(100, max(5, CAST(round(json_extract(data, '$.defaults.dailyLimit') * 20.0 / json_extract(data, '$.budget')) AS INTEGER) * 5)) ELSE 0 END), '$.defaults.dailyLimit'),
  version = version + 1
  WHERE json_type(data, '$.defaults.dailyLimit') IN ('integer', 'real');
UPDATE groups SET data = json_remove(json_set(data, '$.settings.dailyShare', CASE WHEN json_extract(data, '$.settings.dailyLimit') > 0
    THEN min(100, max(5, CAST(round(json_extract(data, '$.settings.dailyLimit') * 20.0 / (SELECT json_extract(h.data, '$.budget') FROM hubs h WHERE h.id = groups.hub)) AS INTEGER) * 5)) ELSE 0 END), '$.settings.dailyLimit'),
  version = version + 1
  WHERE json_type(data, '$.settings.dailyLimit') IN ('integer', 'real');
UPDATE people SET data = json_remove(json_set(data, '$.settings.dailyShare', CASE WHEN json_extract(data, '$.settings.dailyLimit') > 0
    THEN min(100, max(5, CAST(round(json_extract(data, '$.settings.dailyLimit') * 20.0 / (SELECT json_extract(h.data, '$.budget') FROM hubs h WHERE h.id = people.hub)) AS INTEGER) * 5)) ELSE 0 END), '$.settings.dailyLimit'),
  version = version + 1
  WHERE json_type(data, '$.settings.dailyLimit') IN ('integer', 'real');
-- Anything else left under the old name (not a number) is dropped: it never limited anyone.
UPDATE hubs SET data = json_remove(data, '$.defaults.dailyLimit') WHERE json_type(data, '$.defaults.dailyLimit') IS NOT NULL;
UPDATE groups SET data = json_remove(data, '$.settings.dailyLimit') WHERE json_type(data, '$.settings.dailyLimit') IS NOT NULL;
UPDATE people SET data = json_remove(data, '$.settings.dailyLimit') WHERE json_type(data, '$.settings.dailyLimit') IS NOT NULL;
