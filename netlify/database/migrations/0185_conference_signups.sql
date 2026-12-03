-- One person's sign-up to one conference. Who they are is its form entry,
-- as for every form, and the days they're coming are what Luma holds
-- (luma_guests) and what the form asked of Luma (form_entry_luma). Erasing
-- a person deletes their form entries, and so their sign-ups.
CREATE TABLE conference_signups (
  id bigserial PRIMARY KEY,
  conference_id bigint NOT NULL REFERENCES conferences ON DELETE CASCADE,
  -- The form entry made when they sent the sign-up form.
  entry_id bigint NOT NULL UNIQUE REFERENCES form_entries ON DELETE CASCADE,
  -- Their answers to the questions the site only shows, each with the
  -- question as they saw it, the form it was on and when they sent it:
  -- [{"form": "signup", "at": "…", "question": "…", "answer": "…"}].
  answers jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(answers) = 'array'),
  -- Empty if they didn't ask for a bed.
  bed text CHECK (bed IN ('waiting', 'approved', 'declined')),
  -- A staff address, kept as text, as conferences.created_by is, so removing the account leaves the decision.
  bed_decided_by text CHECK (bed_decided_by = lower(bed_decided_by)),
  bed_decided_at timestamptz,
  -- The nights they chose once their bed was approved. Empty until they send them.
  nights date[],
  -- When they pressed the link in the hotel's email to confirm they'll be there.
  hotel_confirmed_at timestamptz,
  -- A note staff write.
  note text CHECK (note <> ''),
  -- A bed approved or declined says who decided and when, and no other does.
  CHECK ((bed_decided_by IS NULL) = (bed_decided_at IS NULL)),
  CHECK ((coalesce(bed, '') IN ('approved', 'declined')) = (bed_decided_at IS NOT NULL))
);

-- A conference's sign-ups, for its page.
CREATE INDEX conference_signups_conference ON conference_signups (conference_id);

-- PauseCon London 2027's sign-up form. Its box says "by email, text and
-- phone", and it asks for a number "for text updates about events", as April
-- 2027's march does.
INSERT INTO forms (form, yes_email, yes_text, number_gives_event_texts, stop_always_wins) VALUES
  ('pausecon-london-2027', true, true, true, false);

-- What the site emails someone about their conference sign-up by itself:
-- that their request for a bed, or for a place that needs approval, has come.
ALTER TABLE email_sends DROP CONSTRAINT email_sends_purpose_check;
ALTER TABLE email_sends ADD CONSTRAINT email_sends_purpose_check CHECK (purpose IN (
  'letter', 'forwarded-reply', 'staff-login', 'staff-alert', 'mailing', 'mailing-test', 'letter-copy', 'relay',
  'supporter-notice', 'office-notice', 'staff-report', 'broadcast', 'preferences-link', 'bulk-notice',
  'broadcast-answer', 'mailing-answer', 'conference-notice'));
