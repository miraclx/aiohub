-- A stream source's good checks in a row while it has trouble (worker/addons.ts; learned:D-AD-2, amended 29 Dec 2026). Its trouble ends
-- only at the second good check in a row: one good check during a sleeping computer's brief wake (seen 26-29 Dec: one six-hour sleep sent
-- four notices) keeps the trouble, its line and its "since", and sends nothing; a problem check between sets it back to 0. Always 0 while
-- the source has no trouble. Written with the check's row, as every other column of it is. Only adds.
ALTER TABLE addon_checks ADD COLUMN good INTEGER NOT NULL DEFAULT 0;
