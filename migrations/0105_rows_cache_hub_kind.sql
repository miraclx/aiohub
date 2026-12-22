-- Queries ask rows_cache by hub and kind (counts of recs/ahead/cert/shelf/previews and the page's state lookup). The
-- primary key starts (hub, person, kind), so without this the planner scans every cached row for the hub once per subquery.
CREATE INDEX IF NOT EXISTS rows_cache_hub_kind ON rows_cache (hub, kind);
