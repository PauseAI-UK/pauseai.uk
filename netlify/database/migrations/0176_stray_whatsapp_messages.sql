-- A WhatsApp message that answers no text of ours and doesn't ask to join
-- starts a chat in the waiting room, as a row in its own state, 'stray',
-- so staff can read it and answer it on the site. A stray number hasn't
-- asked to join, so it has no asked_at until it does, when it becomes
-- 'asked' and is welcomed as anyone is.

ALTER TABLE waiting_room DROP CONSTRAINT waiting_room_state_check;
ALTER TABLE waiting_room ADD CONSTRAINT waiting_room_state_check
  CHECK (state IN ('stray', 'asked', 'held', 'let-in', 'dismissed'));

ALTER TABLE waiting_room ALTER COLUMN asked_at DROP NOT NULL;
ALTER TABLE waiting_room ADD CONSTRAINT waiting_room_asked
  CHECK ((state = 'stray') = (asked_at IS NULL));
