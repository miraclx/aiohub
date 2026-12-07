-- Kept copies (0062, worker/kept.ts): `acts`, 1 when what the copy holds follows what the person does (one of their own lists, a row the
-- hub makes from their watching, a For you or Right now place, or anything not known to be everybody's), 0 for a row that is the same
-- whatever they watch (Trending, Top Rated, Popular, the Services, Genres and Mixed Genre folders, the libraries). Something they did sets
-- aside and makes again only the copies that act on it, and every copy while their Watched titles leaves watched titles out everywhere
-- (read as the copy is looked at). A copy from before this is taken to act, as every copy did.
ALTER TABLE kept ADD COLUMN acts INTEGER NOT NULL DEFAULT 1;
