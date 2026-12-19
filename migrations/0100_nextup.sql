-- One show's Next Up set right by the hub, counted by hub and day beside the streams' counts (learned:D-AM-2; worker/nextup.ts). Added only.
-- `nextup`: how many answers to /Shows/NextUp with a SeriesId the hub answered by Jellyfin's rule as the person's server got it wrong.
--   TEMPORARY: once the server answers by the rule and this stays at 0 for two weeks the correction goes; the column stays, at 0.
ALTER TABLE stream_counts ADD COLUMN nextup INTEGER NOT NULL DEFAULT 0;
