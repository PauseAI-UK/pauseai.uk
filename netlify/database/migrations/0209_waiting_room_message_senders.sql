-- Who sent each of our messages in the waiting room: the staff member's
-- email, lowercased, or 'pauseai.uk' (SITE_ACTOR, lib/broadcasts/broadcasts.ts)
-- for the site's own: the welcome, asking why, "we're checking" and the
-- invite link. Theirs have none, as only ours (`ours`) have a sender. Ours
-- sent before this have none either, but those matched below.
ALTER TABLE waiting_room_messages
  ADD COLUMN sent_by text CHECK (sent_by = lower(sent_by)),
  ADD CONSTRAINT waiting_room_messages_sent_by_ours CHECK (sent_by IS NULL OR ours);

-- The staff member who last answered each person is on their row
-- (dealt_by), saved a few milliseconds after the message it sent. Nothing to
-- do sets it too, but sends no message, so no message's time matches it.
UPDATE waiting_room_messages m
SET sent_by = w.dealt_by
FROM waiting_room w
WHERE m.person_id = w.id AND m.ours AND w.dealt_by IS NOT NULL
  AND abs(extract(epoch FROM m.at - w.dealt_at)) < 1;
