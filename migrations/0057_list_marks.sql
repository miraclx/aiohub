-- How far the hub has looked at a person's MDBList watchlist and dropped shows for changes made outside their apps, to copy to
-- Trakt (worker/listmoves.ts): {l, d, m} in seconds. NULL means nothing looked at yet: the first look starts from then.
ALTER TABLE sync ADD COLUMN marks TEXT;
