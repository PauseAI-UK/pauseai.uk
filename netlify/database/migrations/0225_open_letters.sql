-- Open letters people sign on the site with an email address from a
-- university, the first of them to the University of Cambridge. A signature
-- is a form entry, on the letter's own form, made once the person has used
-- the link emailed to the address they gave.

-- The letter's form. Its box is for email alone, as it asks for no number.
INSERT INTO forms (form, yes_email, yes_text, number_gives_event_texts, stop_always_wins) VALUES
  ('cambridge-open-letter', true, false, false, false);

-- What a signature has beyond its form entry. Which letter it's on is the
-- entry's form. Erasing a person deletes their form entries, and so their
-- signatures.
CREATE TABLE open_letter_signatures (
  entry_id bigint PRIMARY KEY,
  -- Empty for someone with none, as some staff are.
  college text CHECK (college <> ''),
  role text NOT NULL CHECK (role IN ('undergraduate', 'postgraduate', 'staff', 'alumni')),
  -- Whether they ticked the box to have their name and college shown on the letter's page.
  show_name boolean NOT NULL,
  org_id smallint NOT NULL DEFAULT coalesce(nullif(current_setting('app.org', true), ''), '1')::smallint
    REFERENCES organisations,
  FOREIGN KEY (entry_id, org_id) REFERENCES form_entries (id, org_id) ON DELETE CASCADE
);
ALTER TABLE open_letter_signatures ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY own_organisation ON open_letter_signatures
  USING (org_id = current_setting('app.org')::smallint)
  WITH CHECK (org_id = current_setting('app.org')::smallint);

-- One row is a letter's form filled in, whose emailed link hasn't been used.
-- Using the link makes it a signature and deletes the row; one never used is
-- deleted once it has expired. Nobody is a supporter by a row here.
CREATE TABLE open_letter_requests (
  -- The hash of the link's token, so the database alone can't sign for anyone.
  token_hash text PRIMARY KEY,
  form text NOT NULL,
  name text NOT NULL CHECK (name <> ''),
  email text NOT NULL CHECK (email = lower(email)),
  college text CHECK (college <> ''),
  role text NOT NULL CHECK (role IN ('undergraduate', 'postgraduate', 'staff', 'alumni')),
  show_name boolean NOT NULL,
  -- The box to hear from us.
  contact_consent boolean NOT NULL,
  utm_source text,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  org_id smallint NOT NULL DEFAULT coalesce(nullif(current_setting('app.org', true), ''), '1')::smallint
    REFERENCES organisations,
  FOREIGN KEY (form, org_id) REFERENCES forms (form, org_id)
);
ALTER TABLE open_letter_requests ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY own_organisation ON open_letter_requests
  USING (org_id = current_setting('app.org')::smallint)
  WITH CHECK (org_id = current_setting('app.org')::smallint);

-- How many links an address has been sent lately, and its rows for erasure.
CREATE INDEX open_letter_requests_email ON open_letter_requests (email);

-- The email with the link that signs an open letter.
ALTER TABLE email_sends DROP CONSTRAINT email_sends_purpose_check;
ALTER TABLE email_sends ADD CONSTRAINT email_sends_purpose_check CHECK (purpose IN (
  'letter', 'forwarded-reply', 'staff-login', 'staff-alert', 'mailing', 'mailing-test', 'letter-copy', 'relay',
  'supporter-notice', 'office-notice', 'staff-report', 'broadcast', 'preferences-link', 'bulk-notice',
  'broadcast-answer', 'mailing-answer', 'conference-notice', 'open-letter-link'));
