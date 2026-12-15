-- Which kind of campaign each is (CAMPAIGN_KINDS, lib/campaign-kinds.ts):
-- one of pauseai.info's old ones, kept so their letters count, with no page
-- here; one of the code's, whose page and move-on words are in the code
-- (lib/content/pauseai-uk/email-your-mp.ts), its title and ask here; or one
-- staff made on the staff site, who made it in created_by.
ALTER TABLE campaigns ADD COLUMN kind text;

UPDATE campaigns SET kind = CASE
  WHEN created_by IS NOT NULL THEN 'staff'
  WHEN slug IN ('regulate-letter-pm', 'support-sobel-bill') THEN 'code'
  ELSE 'pauseai-info'
END;

-- The default is for the site deployed before this, whose insert of a
-- campaign staff make names no kind, while this runs ahead of its publish.
ALTER TABLE campaigns
  ALTER COLUMN kind SET NOT NULL,
  ALTER COLUMN kind SET DEFAULT 'staff',
  ADD CONSTRAINT campaigns_kind_check CHECK (kind IN ('pauseai-info', 'code', 'staff')),
  ADD CONSTRAINT campaigns_kind_made_check CHECK ((kind = 'staff') = (created_by IS NOT NULL));
