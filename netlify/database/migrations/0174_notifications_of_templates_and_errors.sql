-- A notification can be about a WhatsApp template or an error seen on the
-- site, as it is about a blocked address, a mailing, an event or a Gmail:
-- a column each, with a foreign key, so deleting the template or the error
-- deletes its notifications. At most one of them is set.

ALTER TABLE notifications
  ADD COLUMN template_id bigint REFERENCES whatsapp_templates ON DELETE CASCADE,
  ADD COLUMN error_id bigint REFERENCES errors_seen ON DELETE CASCADE;

ALTER TABLE notifications DROP CONSTRAINT notifications_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_about_one
  CHECK (num_nonnulls(blocked_address, mailing_id, luma_event_id, gmail_account, template_id, error_id) <= 1);

-- One open of each kind about each thing, a template and an error among
-- them. The code before this migration names the index's columns to update
-- an open one, so while it's being replaced, opening one again fails until
-- the deploy is published.
DROP INDEX notifications_open;
CREATE UNIQUE INDEX notifications_open
  ON notifications (kind, blocked_address, mailing_id, luma_event_id, gmail_account, template_id, error_id,
    (facts ->> 'job'))
  NULLS NOT DISTINCT WHERE ended_at IS NULL;

-- What deleting a template or an error cascades to.
CREATE INDEX notifications_template ON notifications (template_id) WHERE template_id IS NOT NULL;
CREATE INDEX notifications_error ON notifications (error_id) WHERE error_id IS NOT NULL;

-- Every error seen that's still to do waits as a notification, as the
-- Errors page lists it. Each was emailed when it was first seen, so none
-- has a send to make.
INSERT INTO notifications (kind, error_id, opened_at)
SELECT 'error-seen', id, first_seen FROM errors_seen WHERE done_at IS NULL;
