-- Who can be picked (worker/together.ts, pickable; learned:D-PE-16, owner 26 Dec), for a watch session and for Watched with alike: anyone
-- someone shares a profile circle with, always; anyone else only once they turn on "Let anyone in the hub find me" (`findable`), the one
-- switch that replaces "Let people invite me to watch together" (`together_open`). Added only: `together_open` stays as it was, read by
-- nothing from now on, so a version from before still finds it. Whoever had the old switch on has the new one on.
ALTER TABLE people ADD COLUMN findable INTEGER NOT NULL DEFAULT 0;
UPDATE people SET findable = together_open;
-- (Watched with, the same day, needs no column: its asks are watch-together records, `together.why` 'with', one for each entry asked
-- about, begun and ended with it; `together_people` the people asked, `together_plays` the copies made once they said yes.)
