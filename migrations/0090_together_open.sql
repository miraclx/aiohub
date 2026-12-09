-- Watching together is each person's to turn on (worker/together.ts, setOpen; learned:D-WT-1, owner 10 Dec): "Let people invite me to
-- watch together" under You. Off for everyone until they turn it on, those already here included: only people with it on are listed for
-- others to pick, can be asked, can start one or join one, and have their name on other members' pages.
ALTER TABLE people ADD COLUMN together_open INTEGER NOT NULL DEFAULT 0;
