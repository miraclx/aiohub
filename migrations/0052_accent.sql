-- Each account's accent colour (Account, Appearance), beside its theme: amber (the default), coral, violet, sky, teal, rose or
-- mono (the text colour). Only added; every account starts on amber, as the site looked before.
ALTER TABLE accounts ADD COLUMN accent TEXT NOT NULL DEFAULT 'amber';
