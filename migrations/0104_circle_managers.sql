-- A profile circle may have more than one manager: any active member the circle's managers (or whoever runs the hub) promote.
-- Managers can administer the circle like its creator could: rename, rotate, invite, share, add/remove people, reorder and delete.
-- Existing circles start with their current person creator as their manager. Circles made by the hub manager have owner '#hub'
-- and no person manager; the hub manager continues to administer every circle.
CREATE TABLE circle_managers (
  hub TEXT NOT NULL,
  circle TEXT NOT NULL,
  person TEXT NOT NULL,
  added INTEGER NOT NULL,
  PRIMARY KEY (hub, circle, person)
);
CREATE INDEX circle_managers_person ON circle_managers (hub, person);
INSERT OR IGNORE INTO circle_managers (hub, circle, person, added)
  SELECT hub, id, owner, created FROM circles WHERE owner != '#hub';
