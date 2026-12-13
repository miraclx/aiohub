-- A screen is a device's sign-in, not its name (learned:D-WT-1, amended 14 Dec; learned:D-PB-1). Added only.
-- `screen`: the device's sign-in as the site shows and removes it by (devices.ref), never the token's hash; '' for rows from before.
--   On `plays`, the screen the title follows: the last one to act on it (worker/front.ts, note and stepOf). On `sittings`, whose screen
--   the sitting is, so two devices of one person with the same name are two sittings.
-- `lead_paused`: the watch session's play was last heard paused, so it holds until its screen stops or the session ends
--   (worker/together.ts, free).
ALTER TABLE plays ADD COLUMN screen TEXT NOT NULL DEFAULT '';
ALTER TABLE sittings ADD COLUMN screen TEXT NOT NULL DEFAULT '';
ALTER TABLE together ADD COLUMN lead_paused INTEGER NOT NULL DEFAULT 0;
