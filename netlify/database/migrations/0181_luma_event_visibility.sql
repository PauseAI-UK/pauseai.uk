-- Who can see an event on Luma, and whether its guests need approving: the
-- staff events pages mark one that isn't public and one that needs approval.
-- Every event stored so far was public.
ALTER TABLE luma_events
  ADD COLUMN visibility text NOT NULL DEFAULT 'public'
    CHECK (visibility IN ('public', 'members-only', 'private')),
  ADD COLUMN require_approval boolean NOT NULL DEFAULT false;
