-- Passkey challenges already answered (worker/passkeys.ts, firstUse): a challenge is good once, not for its whole five minutes. Kept by
-- whose sign-in it was (a person's: their hub and id; the manager's own: '' and their account's id) until it would have expired anyway,
-- and every expired one goes whenever another is noted, so there are never more than five minutes' worth.
CREATE TABLE passkey_challenges (hub TEXT NOT NULL, owner TEXT NOT NULL, challenge TEXT NOT NULL, expires INTEGER NOT NULL, PRIMARY KEY (hub, owner, challenge));
CREATE INDEX passkey_challenges_expires ON passkey_challenges (expires);
-- The authenticator's own count of its signatures, as of the last sign-in (WebAuthn's signCount). One that does not go up after it was
-- above 0 may be a copy of the passkey, and is refused. 0 until a passkey's first sign-in, and for the many that always say 0.
ALTER TABLE passkeys ADD COLUMN signs INTEGER NOT NULL DEFAULT 0;
ALTER TABLE person_passkeys ADD COLUMN signs INTEGER NOT NULL DEFAULT 0;
