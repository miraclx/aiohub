-- What each kept page of someone's Trakt and MDBList history says of each title (its id, type, TMDB id and when), kept beside the page as
-- it is written (worker/seen.ts reads it: what they have seen). It was taken out of every page each time it was read, by json_each, one
-- row read for each title: about 320,000 rows read on 7 Dec 2026, as every For you row an app opened read it again. Made by these
-- triggers from the page itself, with the very expression the reader used, so it is the same text; only when the page's titles changed.
-- (A page from before now has it made below; one without it is read as before: seen.ts.)
ALTER TABLE rows_cache ADD COLUMN ids TEXT;
CREATE TRIGGER rows_cache_ids_made AFTER INSERT ON rows_cache WHEN new.kind = 'history' OR new.kind LIKE 'history.%' OR new.kind = 'mdb_history' BEGIN
  UPDATE rows_cache SET ids = (SELECT json_group_array(json_array(json_extract(value, '$.id'), json_extract(value, '$.type'), json_extract(value, '$.tmdb'), json_extract(value, '$.at'))) FROM json_each(CASE WHEN json_valid(new.items) THEN new.items ELSE '[]' END))
    WHERE hub = new.hub AND person = new.person AND kind = new.kind;
END;
CREATE TRIGGER rows_cache_ids_changed AFTER UPDATE OF items ON rows_cache WHEN (new.kind = 'history' OR new.kind LIKE 'history.%' OR new.kind = 'mdb_history') AND (new.items IS NOT old.items OR new.ids IS NULL) BEGIN
  UPDATE rows_cache SET ids = (SELECT json_group_array(json_array(json_extract(value, '$.id'), json_extract(value, '$.type'), json_extract(value, '$.tmdb'), json_extract(value, '$.at'))) FROM json_each(CASE WHEN json_valid(new.items) THEN new.items ELSE '[]' END))
    WHERE hub = new.hub AND person = new.person AND kind = new.kind;
END;
UPDATE rows_cache SET ids = (SELECT json_group_array(json_array(json_extract(value, '$.id'), json_extract(value, '$.type'), json_extract(value, '$.tmdb'), json_extract(value, '$.at'))) FROM json_each(CASE WHEN json_valid(items) THEN items ELSE '[]' END))
  WHERE kind = 'history' OR kind LIKE 'history.%' OR kind = 'mdb_history';
