-- Kept copies (0062, worker/kept.ts). `lib`: the request names a library that was among the person's libraries when it was kept.
-- `gone`: when their server first said there is no such thing (a 404 or like it) while a copy was kept (milliseconds; 0 once it answers).
ALTER TABLE kept ADD COLUMN lib INTEGER NOT NULL DEFAULT 0;
ALTER TABLE kept ADD COLUMN gone INTEGER NOT NULL DEFAULT 0;
-- `again`: not made again behind before this, after a round in which nothing of theirs answered (milliseconds).
ALTER TABLE kept_people ADD COLUMN again INTEGER NOT NULL DEFAULT 0;
