-- The Pause superintelligence campaign, in the code, which names no ask.
INSERT INTO campaigns (slug, title, kind, org_id) VALUES
  ('pause-superintelligence', 'Pause superintelligence', 'code', 1);

-- A campaign's second send (lib/letters/second-send.server.ts): each letter
-- whose writer kept it goes again at second_send_at, in its first send's
-- thread, opening with second_send_opening above the letter quoted.
ALTER TABLE campaigns
  ADD COLUMN second_send_at timestamptz,
  ADD COLUMN second_send_opening text CHECK (second_send_opening <> ''),
  ADD CONSTRAINT campaigns_second_send CHECK ((second_send_at IS NULL) = (second_send_opening IS NULL));

-- A letter's second send: none when it wasn't offered; declined, wanted or
-- cancelled by its writer; then sending, sent or uncertain, as the first
-- send is (letters.status). Its writer's copy of it is second_copy_state,
-- as copy_state is the first send's, once it has gone.
ALTER TABLE letters_from_supporters
  ADD COLUMN second_send text CHECK (second_send IN ('declined', 'wanted', 'cancelled', 'sending', 'sent', 'uncertain')),
  ADD COLUMN second_send_taken_at timestamptz,
  ADD COLUMN second_copy_state text CHECK (second_copy_state IN ('queued', 'sending', 'sent', 'held', 'uncertain')),
  ADD COLUMN second_copy_taken_at timestamptz,
  -- What the writer's browser holds after sending, and nobody else, for the
  -- thank-you page to cancel the second send by.
  ADD COLUMN writer_key uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,
  ADD CONSTRAINT letters_from_supporters_second_copy CHECK ((second_copy_state IS NULL) OR (second_send = 'sent'));

ALTER TABLE letter_events DROP CONSTRAINT letter_events_status_check;
ALTER TABLE letter_events ADD CONSTRAINT letter_events_status_check CHECK (status IN (
  'queued', 'sent', 'uncertain', 'failed', 'skipped', 'bounced', 'spam_complaint', 'copy_sent', 'copy_held',
  'copy_uncertain', 'copy_delayed', 'copy_bounced', 'replied', 'auto_reply', 'not_relayed', 'relay_queued',
  'relay_held', 'relayed', 'relay_uncertain', 'relay_delayed', 'relay_bounced', 'notice', 'office_told', 'sending',
  'second_sent', 'second_uncertain', 'second_bounced', 'second_copy_sent', 'second_copy_held',
  'second_copy_uncertain', 'second_copy_bounced'));

ALTER TABLE email_sends DROP CONSTRAINT email_sends_purpose_check;
ALTER TABLE email_sends ADD CONSTRAINT email_sends_purpose_check CHECK (purpose IN (
  'letter', 'forwarded-reply', 'staff-login', 'staff-alert', 'mailing', 'mailing-test', 'letter-copy', 'relay',
  'supporter-notice', 'office-notice', 'staff-report', 'broadcast', 'preferences-link', 'bulk-notice',
  'broadcast-answer', 'mailing-answer', 'conference-notice', 'second-send', 'second-send-copy'));
