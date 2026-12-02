-- Each person's own theme and accent for their page (You, Appearance), as an account has (0001, 0052). Only added: everyone starts
-- on dark and violet, as their page looked before.
ALTER TABLE people ADD COLUMN theme TEXT NOT NULL DEFAULT 'dark';
ALTER TABLE people ADD COLUMN accent TEXT NOT NULL DEFAULT 'violet';
