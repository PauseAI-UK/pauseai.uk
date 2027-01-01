-- The send log: a row for each message the site sends, by email or text
-- (sends), with what only an email has kept apart (email_sends), and what
-- its provider said of it later (send_events), so a report of a message is
-- filed in one place, whatever the message was for.
ALTER TABLE email_sends RENAME TO sends;
ALTER SEQUENCE email_sends_id_seq RENAME TO sends_id_seq;
ALTER TABLE sends RENAME CONSTRAINT email_sends_pkey TO sends_pkey;
ALTER TABLE sends RENAME CONSTRAINT email_sends_check TO sends_check;
ALTER TABLE sends RENAME CONSTRAINT email_sends_from_address_check TO sends_from_address_check;
ALTER TABLE sends RENAME CONSTRAINT email_sends_outcome_check TO sends_outcome_check;
ALTER TABLE sends RENAME CONSTRAINT email_sends_broadcast_message_id_fkey TO sends_broadcast_message_id_fkey;
ALTER TABLE sends RENAME CONSTRAINT email_sends_letter_id_fkey TO sends_letter_id_fkey;
ALTER TABLE sends RENAME CONSTRAINT email_sends_org_id_fkey TO sends_org_id_fkey;
ALTER INDEX email_sends_address RENAME TO sends_address;
ALTER INDEX email_sends_at RENAME TO sends_at;
ALTER INDEX email_sends_letter RENAME TO sends_letter;
ALTER INDEX email_sends_message_id RENAME TO sends_message_id;
ALTER TABLE sends ADD UNIQUE (id, org_id);

-- Who sent it: Postmark, a Gmail account or WhatsApp; and what it went as.
ALTER TABLE sends RENAME COLUMN backend TO provider;
ALTER TABLE sends ALTER COLUMN provider DROP DEFAULT;
ALTER TABLE sends DROP CONSTRAINT email_sends_backend_check;
ALTER TABLE sends ADD CONSTRAINT sends_provider_check CHECK (provider IN ('postmark', 'gmail', 'whatsapp'));
ALTER TABLE sends ADD COLUMN went_as text CHECK (went_as IN ('email', 'whatsapp'));
UPDATE sends SET went_as = 'email';
ALTER TABLE sends ALTER COLUMN went_as SET NOT NULL,
  ADD CONSTRAINT sends_went_as_provider CHECK ((provider IN ('postmark', 'gmail')) = (went_as = 'email')),
  ADD UNIQUE (id, provider, org_id);

ALTER TABLE sends DROP CONSTRAINT email_sends_purpose_check;
ALTER TABLE sends ADD CONSTRAINT sends_purpose_check CHECK (purpose IN ('letter', 'forwarded-reply', 'staff-login',
  'staff-alert', 'mailing', 'mailing-test', 'letter-copy', 'relay', 'supporter-notice', 'office-notice', 'staff-report',
  'broadcast', 'preferences-link', 'bulk-notice', 'broadcast-answer', 'mailing-answer', 'conference-notice',
  'open-letter-link', 'waiting-room'));

-- To whom and from: an email address, or a number in its international
-- form. An erased broadcast copy's send keeps neither, as the copy keeps no
-- address, so the broadcast's counts stay true.
ALTER TABLE sends ALTER COLUMN address DROP NOT NULL;

-- The message it sent, where the site keeps one: a broadcast's copy, our
-- answer to a reply to one, our message in the WhatsApp waiting room, or a
-- letter. A send outlives its message, so one that failed, whose message
-- is forgotten, stays in the log.
ALTER TABLE waiting_room_messages ADD UNIQUE (id, org_id);
ALTER TABLE sends
  ADD COLUMN broadcast_answer_id bigint,
  ADD FOREIGN KEY (broadcast_answer_id, org_id) REFERENCES broadcast_answers (id, org_id)
    ON DELETE SET NULL (broadcast_answer_id),
  ADD COLUMN waiting_room_message_id bigint,
  ADD FOREIGN KEY (waiting_room_message_id, org_id) REFERENCES waiting_room_messages (id, org_id)
    ON DELETE SET NULL (waiting_room_message_id),
  ADD CONSTRAINT sends_one_message
    CHECK (num_nonnulls(broadcast_message_id, broadcast_answer_id, waiting_room_message_id, letter_id) <= 1);
CREATE INDEX sends_broadcast_message ON sends (broadcast_message_id) WHERE broadcast_message_id IS NOT NULL;
CREATE INDEX sends_broadcast_answer ON sends (broadcast_answer_id) WHERE broadcast_answer_id IS NOT NULL;
CREATE INDEX sends_waiting_room_message ON sends (waiting_room_message_id) WHERE waiting_room_message_id IS NOT NULL;

-- What only an email has, a row for each send that's an email: its
-- Message-ID header and Gmail thread, which a reply names; its subject;
-- the Gmail account it went from; and whether it was read from that
-- account's Sent mail rather than sent by the site.
CREATE TABLE email_sends (
  send_id bigint PRIMARY KEY,
  provider text NOT NULL CHECK (provider IN ('postmark', 'gmail')),
  rfc_message_id text,
  gmail_thread_id text,
  subject text,
  sender text CHECK (sender = lower(sender)),
  imported boolean NOT NULL DEFAULT false,
  org_id smallint NOT NULL DEFAULT coalesce(nullif(current_setting('app.org', true), ''), '1')::smallint
    REFERENCES organisations,
  FOREIGN KEY (send_id, provider, org_id) REFERENCES sends (id, provider, org_id) ON DELETE CASCADE,
  CONSTRAINT email_sends_gmail_sender CHECK (provider <> 'gmail' OR sender IS NOT NULL)
);
ALTER TABLE email_sends ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY own_organisation ON email_sends
  USING (org_id = current_setting('app.org')::smallint)
  WITH CHECK (org_id = current_setting('app.org')::smallint);
INSERT INTO email_sends (send_id, provider, rfc_message_id, gmail_thread_id, subject, sender, imported, org_id)
SELECT id, provider, rfc_message_id, gmail_thread_id, subject, sender, imported, org_id FROM sends;
DROP INDEX email_sends_imported_thread, email_sends_rfc_message_id, email_sends_sender;
CREATE INDEX email_sends_imported_thread ON email_sends (sender, gmail_thread_id) WHERE imported;
CREATE INDEX email_sends_rfc_message_id ON email_sends (rfc_message_id) WHERE rfc_message_id IS NOT NULL;
CREATE INDEX email_sends_sender ON email_sends (sender) WHERE sender IS NOT NULL;
ALTER TABLE sends DROP COLUMN rfc_message_id, DROP COLUMN gmail_thread_id, DROP COLUMN subject, DROP COLUMN sender,
  DROP COLUMN imported;

-- What a provider said of a send after taking it: delivered, read, failed
-- with its why, or for an email bounced. Insert-only.
CREATE TABLE send_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  send_id bigint NOT NULL,
  at timestamptz NOT NULL DEFAULT now(),
  kind text NOT NULL CHECK (kind IN ('delivered', 'read', 'failed', 'bounced', 'soft-bounced')),
  details jsonb NOT NULL DEFAULT '{}',
  org_id smallint NOT NULL DEFAULT coalesce(nullif(current_setting('app.org', true), ''), '1')::smallint
    REFERENCES organisations,
  FOREIGN KEY (send_id, org_id) REFERENCES sends (id, org_id) ON DELETE CASCADE
);
CREATE INDEX send_events_send ON send_events (send_id, at);
ALTER TABLE send_events ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY own_organisation ON send_events
  USING (org_id = current_setting('app.org')::smallint)
  WITH CHECK (org_id = current_setting('app.org')::smallint);

-- Every text sent before: a broadcast's copy, our answer to a reply, and
-- our messages in the waiting room, each with WhatsApp's ID for it. An
-- email copy whose send wasn't logged with it gets its send too.
INSERT INTO sends (at, purpose, provider, went_as, address, outcome, message_id, broadcast_message_id, org_id)
SELECT coalesce(c.sent_at, c.handed_at, m.updated_at), 'broadcast', m.provider,
  CASE WHEN m.provider = 'whatsapp' THEN 'whatsapp' ELSE 'email' END, c.address, 'sent', c.provider_message_id, c.id,
  c.org_id
FROM broadcast_messages c JOIN mailings m ON m.id = c.mailing_id
WHERE c.provider_message_id IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM sends s WHERE s.broadcast_message_id = c.id AND s.message_id = c.provider_message_id);

INSERT INTO sends (at, purpose, provider, went_as, address, outcome, message_id, broadcast_answer_id, org_id)
SELECT coalesce(a.sent_at, a.created_at), 'broadcast-answer', 'whatsapp', 'whatsapp', r.from_address, 'sent',
  a.provider_message_id, a.id, a.org_id
FROM broadcast_answers a JOIN broadcast_replies r ON r.id = a.reply_id
WHERE a.provider_message_id IS NOT NULL;

INSERT INTO sends (at, purpose, provider, went_as, address, outcome, message_id, waiting_room_message_id, org_id)
SELECT m.at, 'waiting-room', 'whatsapp', 'whatsapp', w.number, 'sent', m.provider_message_id, m.id, m.org_id
FROM waiting_room_messages m JOIN waiting_room w ON w.id = m.person_id
WHERE m.ours AND m.provider_message_id IS NOT NULL;

-- What became of each: an answer's events go to its send; a copy's
-- delivery to its newest send, and a failure to the send it was of, at
-- most a minute before it, or else to a send logged for it then.
INSERT INTO send_events (send_id, at, kind, details, org_id)
SELECT s.id, e.at, e.kind, e.details, e.org_id
FROM broadcast_message_events e JOIN sends s ON s.broadcast_answer_id = e.answer_id
WHERE e.answer_id IS NOT NULL AND e.kind IN ('delivered', 'read', 'failed');

INSERT INTO sends (at, purpose, provider, went_as, address, outcome, broadcast_message_id, org_id)
SELECT e.at, 'broadcast', m.provider, CASE WHEN m.provider = 'whatsapp' THEN 'whatsapp' ELSE 'email' END, c.address,
  'failed', c.id, c.org_id
FROM broadcast_message_events e JOIN broadcast_messages c ON c.id = e.message_id JOIN mailings m ON m.id = c.mailing_id
WHERE e.kind = 'failed'
  AND NOT EXISTS (SELECT 1 FROM sends s WHERE s.broadcast_message_id = c.id AND s.at <= e.at + interval '1 minute');

INSERT INTO send_events (send_id, at, kind, details, org_id)
SELECT s.id, e.at, e.kind, e.details, e.org_id
FROM broadcast_message_events e
CROSS JOIN LATERAL (
  SELECT s.id FROM sends s
  WHERE s.broadcast_message_id = e.message_id
    AND (e.kind <> 'failed' OR s.at <= e.at + interval '1 minute')
    AND (e.kind = 'failed' OR s.outcome = 'sent')
  ORDER BY s.at DESC, s.id DESC LIMIT 1
) s
WHERE e.message_id IS NOT NULL AND e.kind IN ('delivered', 'read', 'failed', 'bounced', 'soft-bounced');

INSERT INTO email_sends (send_id, provider, org_id)
SELECT s.id, s.provider, s.org_id FROM sends s
WHERE s.went_as = 'email' AND NOT EXISTS (SELECT 1 FROM email_sends e WHERE e.send_id = s.id);

-- A copy's own history keeps what's about the copy: that someone replied
-- to it, or opted out from it. What became of its sends is theirs.
DELETE FROM broadcast_message_events WHERE answer_id IS NOT NULL OR kind NOT IN ('replied', 'opted-out');
ALTER TABLE broadcast_message_events DROP CONSTRAINT broadcast_message_events_copy_or_answer,
  DROP CONSTRAINT broadcast_message_events_kind_check,
  ADD CONSTRAINT broadcast_message_events_kind_check CHECK (kind IN ('replied', 'opted-out')),
  DROP COLUMN answer_id,
  ALTER COLUMN message_id SET NOT NULL;

-- WhatsApp's ID for a message of ours is its send's alone.
ALTER TABLE broadcast_messages DROP COLUMN provider_message_id;
ALTER TABLE broadcast_answers DROP COLUMN provider_message_id;
UPDATE waiting_room_messages SET provider_message_id = NULL WHERE ours;
ALTER TABLE waiting_room_messages ADD CONSTRAINT waiting_room_messages_theirs_id
  CHECK (NOT ours OR provider_message_id IS NULL);

-- A number a text's provider couldn't reach is kept with that provider, as
-- one WhatsApp can't reach may take another's texts.
ALTER TABLE whatsapp_unreachable RENAME TO unreachable_numbers;
ALTER TABLE unreachable_numbers RENAME CONSTRAINT whatsapp_unreachable_number_check TO unreachable_numbers_number_check;
ALTER TABLE unreachable_numbers RENAME CONSTRAINT whatsapp_unreachable_message_id_fkey
  TO unreachable_numbers_message_id_fkey;
ALTER TABLE unreachable_numbers RENAME CONSTRAINT whatsapp_unreachable_org_id_fkey TO unreachable_numbers_org_id_fkey;
ALTER TABLE unreachable_numbers ADD COLUMN provider text NOT NULL DEFAULT 'whatsapp'
  CONSTRAINT unreachable_numbers_provider_check CHECK (provider IN ('whatsapp'));
ALTER TABLE unreachable_numbers ALTER COLUMN provider DROP DEFAULT;
ALTER TABLE unreachable_numbers DROP CONSTRAINT whatsapp_unreachable_pkey,
  ADD CONSTRAINT unreachable_numbers_pkey PRIMARY KEY (provider, number, org_id);

-- A copy skipped for a number its provider can't reach, whichever provider.
ALTER TABLE broadcast_messages DROP CONSTRAINT broadcast_messages_skip_reason_check;
UPDATE broadcast_messages SET skip_reason = 'unreachable' WHERE skip_reason = 'not-on-whatsapp';
ALTER TABLE broadcast_messages ADD CONSTRAINT broadcast_messages_skip_reason_check CHECK (skip_reason IN ('blocked',
  'unsubscribed', 'no-permission', 'unreachable', 'suppressed', 'bad-number', 'not-going'));
