-- A broadcast to supporters goes under a consent list, its topics, or to
-- everyone going to the events its filter names, whatever lists they're on
-- (to_going): an event message. One or the other, never both. The events
-- are the Event filter's, in `filter`, with its other filters.

ALTER TABLE mailings ADD COLUMN to_going boolean NOT NULL DEFAULT false;

ALTER TABLE mailings DROP CONSTRAINT mailings_topic_for_supporters;
ALTER TABLE mailings ADD CONSTRAINT mailings_topic_or_going CHECK ((audience = 'supporters') = (to_going OR topic IS NOT NULL));
ALTER TABLE mailings ADD CONSTRAINT mailings_going_under_no_topic CHECK (NOT (to_going AND topic IS NOT NULL));

-- A copy of an event message isn't sent to someone who has cancelled, or
-- been declined, since it was scheduled.
ALTER TABLE broadcast_messages DROP CONSTRAINT broadcast_messages_skip_reason_check;
ALTER TABLE broadcast_messages ADD CONSTRAINT broadcast_messages_skip_reason_check CHECK (skip_reason IN ('blocked', 'unsubscribed', 'no-permission', 'not-on-whatsapp', 'suppressed', 'bad-number', 'not-going'));
