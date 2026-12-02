-- Coral and mono are no longer accents (data.ts, ACCENTS): an account on either goes to violet, the default.
UPDATE accounts SET accent = 'violet' WHERE accent IN ('coral', 'mono');
