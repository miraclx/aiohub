-- Plays turned away today by the gate (worker/front.ts, noteBlocked): who tried and why, so a manager knows who may ask why their
-- app isn't playing. Counted only, never what was playing or the device; by UTC day, hub, person and reason, and only once a minute
-- per reason in a running copy. Gone after a week with the request counts (worker/requests.ts).
CREATE TABLE blocked (
  day TEXT NOT NULL,
  hub TEXT NOT NULL,
  person TEXT NOT NULL,
  why TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  first INTEGER NOT NULL,
  last INTEGER NOT NULL,
  PRIMARY KEY (day, hub, person, why)
);
