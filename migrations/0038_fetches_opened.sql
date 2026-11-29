-- When a player app last asked for a title's intro and credits times on that device (front.ts, opened). Only a player asks for
-- them, so a file fetched by the same device around then was a play closed before it began, not a download (api.ts, Activity).
-- 0 when never. A row made by this alone has `at` 0 until the title's file is asked for.
ALTER TABLE fetches ADD COLUMN opened INTEGER NOT NULL DEFAULT 0;
