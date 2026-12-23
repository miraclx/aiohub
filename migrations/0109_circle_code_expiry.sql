-- Circle join codes are short-lived numbers, like Quick Connect. The share link stays until replaced.
ALTER TABLE circle_links ADD COLUMN code_expires INTEGER NOT NULL DEFAULT 0;
