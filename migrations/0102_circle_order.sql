-- Circles and their members have an explicit order: managers and owners can drag circles and the people in them into the
-- order they prefer. The order is the one every app picker and the circles list read. Existing rows keep the order they had:
-- circles oldest first, people with the owner first then by when they joined.
ALTER TABLE circles ADD COLUMN position INTEGER NOT NULL DEFAULT 0;
ALTER TABLE circle_members ADD COLUMN position INTEGER NOT NULL DEFAULT 0;
UPDATE circles SET position = (
  SELECT count(*) FROM circles c2
  WHERE c2.hub = circles.hub AND (c2.created < circles.created OR (c2.created = circles.created AND c2.id < circles.id))
);
UPDATE circle_members SET position = (
  SELECT count(*) FROM circle_members m2 JOIN circles c ON c.hub = m2.hub AND c.id = m2.circle
  WHERE m2.hub = circle_members.hub AND m2.circle = circle_members.circle
    AND ((m2.person = c.owner) > (circle_members.person = c.owner)
      OR ((m2.person = c.owner) = (circle_members.person = c.owner)
        AND (m2.joined < circle_members.joined OR (m2.joined = circle_members.joined AND m2.person < circle_members.person))))
);
