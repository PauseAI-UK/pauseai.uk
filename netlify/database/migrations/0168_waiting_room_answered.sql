-- When someone in the waiting room was last answered: by a staff member's
-- reply or their Nothing to do (dealt_by), or by the site itself, when a
-- message gave a postcode or email for their entry (dealt_by empty).
-- Someone let in whose newest message came after that, and after our
-- newest, is waiting for staff (docs/domain-concepts.md, "The waiting room").

ALTER TABLE waiting_room
  ADD COLUMN dealt_by text CHECK (dealt_by = lower(dealt_by)),
  ADD COLUMN dealt_at timestamptz,
  ADD CHECK (dealt_by IS NULL OR dealt_at IS NOT NULL);
