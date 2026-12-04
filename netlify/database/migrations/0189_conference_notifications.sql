-- A notification can be about a conference, as it is about a campaign: the
-- people waiting for staff to decide their place at one of its events. A
-- column, with a foreign key, so deleting the conference deletes its
-- notifications. At most one of what a notification is about is set.

ALTER TABLE notifications ADD COLUMN conference_id bigint REFERENCES conferences ON DELETE CASCADE;

ALTER TABLE notifications DROP CONSTRAINT notifications_about_one;
ALTER TABLE notifications ADD CONSTRAINT notifications_about_one
  CHECK (num_nonnulls(blocked_address, mailing_id, luma_event_id, gmail_account, template_id, error_id,
    campaign_slug, conference_id) <= 1);

-- One open of each kind about each thing, a conference among them. The code
-- before this migration names the index's columns to update an open one, so
-- while it's being replaced, opening one again fails until the deploy is
-- published.
DROP INDEX notifications_open;
CREATE UNIQUE INDEX notifications_open
  ON notifications (kind, blocked_address, mailing_id, luma_event_id, gmail_account, template_id, error_id,
    campaign_slug, conference_id, (facts ->> 'job'))
  NULLS NOT DISTINCT WHERE ended_at IS NULL;

-- What deleting a conference cascades to.
CREATE INDEX notifications_conference ON notifications (conference_id) WHERE conference_id IS NOT NULL;

ALTER TABLE notifications DROP CONSTRAINT notifications_kind;
ALTER TABLE notifications ADD CONSTRAINT notifications_kind CHECK (kind IN (
  'address-blocked', 'mailing-replies', 'campaign-replies', 'broadcast-replies', 'letters-not-understood',
  'event-untagged', 'template-submitted', 'template-approved', 'template-rejected',
  'template-stopped', 'template-quality', 'broadcast-waiting', 'broadcast-gave-up',
  'whatsapp-alert', 'unmatched-mail', 'error-seen', 'waiting-room', 'press-finds',
  'import-held', 'job-failed', 'job-problems', 'inbox-disconnected', 'gmail-disconnected',
  'conference-waiting'
));

-- Staff who decide someone's place at a conference's event start watching
-- the conference.
ALTER TABLE watchers DROP CONSTRAINT watchers_why_check;
ALTER TABLE watchers ADD CONSTRAINT watchers_why_check
  CHECK (why IN ('created', 'submitted', 'scheduled', 'answered', 'published', 'pressed watch', 'decided'));
