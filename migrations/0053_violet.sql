-- Violet becomes the default accent (styles.css). Every account still on amber has it only because amber was the default until
-- now (the picker went live hours before), so it moves to violet; one that picked another keeps it. New accounts start on violet
-- (worker/api.ts).
UPDATE accounts SET accent = 'violet' WHERE accent = 'amber';
