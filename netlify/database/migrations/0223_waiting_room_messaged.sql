-- Who last messaged someone in the waiting room from their own WhatsApp, and
-- when: the staff member's email, lowercased. The site opens the chat for
-- them, past the day WhatsApp gives our number to write in, so it knows they
-- opened it, not what they sent (docs/concepts/broadcasts.md, "The waiting
-- room").
ALTER TABLE waiting_room
  ADD COLUMN messaged_by text CHECK (messaged_by = lower(messaged_by)),
  ADD COLUMN messaged_at timestamptz,
  ADD CONSTRAINT waiting_room_messaged CHECK ((messaged_by IS NULL) = (messaged_at IS NULL));
