-- Kept empty and unused so a rollback to a version that reads it still works (0108 dropped it; migrations only add).
CREATE TABLE IF NOT EXISTS blocked (
  day TEXT NOT NULL,
  hub TEXT NOT NULL,
  person TEXT NOT NULL,
  why TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  first INTEGER NOT NULL,
  last INTEGER NOT NULL,
  PRIMARY KEY (day, hub, person, why)
);
