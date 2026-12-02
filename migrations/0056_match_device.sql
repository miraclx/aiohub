-- The theme starts on Match device (dark where the device says nothing): new accounts and people are made on it (worker/api.ts).
-- Everyone on dark has it only because dark was the default until now (a person's own theme came hours before), so they move too;
-- an account that picked dark by hand can't be told apart, and picks it again under Appearance.
UPDATE accounts SET theme = 'auto' WHERE theme = 'dark';
UPDATE people SET theme = 'auto' WHERE theme = 'dark';
