-- Something that needs staff, or that they'd want to know: a notification.
-- `kind` is declared in code (lib/email/notification-kinds.ts), which says
-- its category, page and sort. What it's about is a column of its own with
-- a foreign key, at most one set: a blocked address, a mailing, an event,
-- or a staff account's Gmail. `facts`
-- holds what has no table, such as a job's name, and what its words need,
-- such as how many replies wait, never a person's name or address. One kind
-- about one thing is open once: opening it again updates it. It ends when
-- it's done, or, for news, when someone dismisses it.

CREATE TABLE notifications (
  id bigserial PRIMARY KEY,
  kind text NOT NULL,
  blocked_address text REFERENCES email_blocks (address) ON DELETE CASCADE,
  mailing_id bigint REFERENCES mailings ON DELETE CASCADE,
  luma_event_id text REFERENCES luma_events ON DELETE CASCADE,
  gmail_account text REFERENCES staff_accounts (email) ON DELETE CASCADE,
  facts jsonb NOT NULL DEFAULT '{}',
  opened_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  ended_how text CHECK (ended_how IN ('done', 'dismissed')),
  ended_by text REFERENCES staff_accounts (email) ON DELETE SET NULL,
  CHECK (num_nonnulls(blocked_address, mailing_id, luma_event_id, gmail_account) <= 1),
  CHECK ((ended_at IS NULL) = (ended_how IS NULL))
);

-- One open of each kind about each thing; a job's by its name.
CREATE UNIQUE INDEX notifications_open
  ON notifications (kind, blocked_address, mailing_id, luma_event_id, gmail_account, (facts ->> 'job'))
  NULLS NOT DISTINCT WHERE ended_at IS NULL;

-- What unblocking an address, or deleting a mailing, an event or a staff account, cascades to.
CREATE INDEX notifications_blocked_address ON notifications (blocked_address) WHERE blocked_address IS NOT NULL;
CREATE INDEX notifications_mailing ON notifications (mailing_id) WHERE mailing_id IS NOT NULL;
CREATE INDEX notifications_luma_event ON notifications (luma_event_id) WHERE luma_event_id IS NOT NULL;
CREATE INDEX notifications_gmail_account ON notifications (gmail_account) WHERE gmail_account IS NOT NULL;
CREATE INDEX notifications_ended_by ON notifications (ended_by) WHERE ended_by IS NOT NULL;

-- One notification sent to one place, so nothing goes twice; one whose
-- `sent_at` is empty failed, and is tried again.
CREATE TABLE notification_sends (
  notification_id bigint NOT NULL REFERENCES notifications ON DELETE CASCADE,
  channel text NOT NULL CHECK (channel IN ('email')),
  recipient text NOT NULL,
  sent_at timestamptz,
  PRIMARY KEY (notification_id, channel, recipient)
);

-- Every politician in office whose address is blocked now waits as a
-- notification, as the dashboard showed them. Each was emailed when it was
-- blocked, so none has a send to make.
INSERT INTO notifications (kind, blocked_address, opened_at)
SELECT DISTINCT ON (b.address) 'address-blocked', b.address, p.at
FROM email_blocks b
  JOIN email_problems p ON p.id = b.problem_id
  JOIN notable_people n ON lower(n.email) = b.address AND n.status = 'in_office'
ORDER BY b.address;

-- Every mailing with politicians' replies waiting for staff, and how many,
-- as the dashboard showed them (replyToCheck in lib/letters/copy-states.ts).
-- None was emailed, and none is now.
INSERT INTO notifications (kind, mailing_id, facts, opened_at)
SELECT 'mailing-replies', m.id, jsonb_build_object('replies', count(*)), min(r.at)
FROM letter_replies r
  JOIN letters_from_pauseai p ON p.id = r.letter_id
  JOIN mailings m ON m.id = p.mailing_id
WHERE NOT r.from_us AND NOT r.from_supporter
  AND NOT EXISTS (SELECT 1 FROM letter_events e WHERE e.letter_id = r.letter_id AND e.status = 'auto_reply'
    AND e.details->>'gmailMessageId' = r.gmail_message_id)
  AND NOT EXISTS (SELECT 1 FROM letter_replies d WHERE d.letter_id = r.letter_id AND (d.at, d.id) >= (r.at, r.id)
    AND (d.from_us OR d.dealt_at IS NOT NULL))
  AND NOT EXISTS (SELECT 1 FROM ask_statuses s JOIN letters sl ON sl.notable_person_id = s.notable_person_id
    WHERE sl.id = r.letter_id AND s.ask = m.ask AND s.updated_at >= r.at AND s.updated_by LIKE '%@%')
GROUP BY m.id;

-- Every broadcast with replies waiting for staff, but automatic ones, and
-- how many, as the dashboard showed them. None is emailed now.
INSERT INTO notifications (kind, mailing_id, facts, opened_at)
SELECT 'broadcast-replies', c.mailing_id, jsonb_build_object('replies', count(*)), min(r.received_at)
FROM broadcast_replies r JOIN broadcast_messages c ON c.id = r.message_id
WHERE r.outcome IS NULL AND NOT r.automatic
GROUP BY c.mailing_id;

-- Every body's import held for a decision, and every job whose newest run
-- failed, as the dashboard showed them. None is emailed now.
INSERT INTO notifications (kind, facts, opened_at)
SELECT DISTINCT ON (job) 'import-held', jsonb_build_object('job', job), at
FROM import_runs WHERE status = 'held' ORDER BY job, at DESC;
INSERT INTO notifications (kind, facts, opened_at)
SELECT 'job-failed', jsonb_build_object('job', job), at
FROM (SELECT DISTINCT ON (job) job, status, at FROM import_runs
      WHERE result->>'stoppedBy' IS DISTINCT FROM 'running' ORDER BY job, at DESC, id DESC) newest
WHERE status = 'failed';
