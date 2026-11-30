-- Where a title's file was fetched from (front.ts, fetched): the place and network of the fetch that began the row, as a play
-- keeps them, for the download lines on Activity. Empty for fetches made before this.
ALTER TABLE fetches ADD COLUMN place TEXT NOT NULL DEFAULT '';
ALTER TABLE fetches ADD COLUMN net TEXT NOT NULL DEFAULT '';
