-- A notification can be about a campaign, as it is about a mailing: its
-- replies waiting for staff. A column, with a foreign key, so deleting the
-- campaign deletes its notifications. At most one of what a notification is
-- about is set.

ALTER TABLE notifications ADD COLUMN campaign_slug text REFERENCES campaigns ON DELETE CASCADE;

ALTER TABLE notifications DROP CONSTRAINT notifications_about_one;
ALTER TABLE notifications ADD CONSTRAINT notifications_about_one
  CHECK (num_nonnulls(blocked_address, mailing_id, luma_event_id, gmail_account, template_id, error_id,
    campaign_slug) <= 1);

-- One open of each kind about each thing, a campaign among them. The code
-- before this migration names the index's columns to update an open one, so
-- while it's being replaced, opening one again fails until the deploy is
-- published.
DROP INDEX notifications_open;
CREATE UNIQUE INDEX notifications_open
  ON notifications (kind, blocked_address, mailing_id, luma_event_id, gmail_account, template_id, error_id,
    campaign_slug, (facts ->> 'job'))
  NULLS NOT DISTINCT WHERE ended_at IS NULL;

-- What deleting a campaign cascades to.
CREATE INDEX notifications_campaign ON notifications (campaign_slug) WHERE campaign_slug IS NOT NULL;
