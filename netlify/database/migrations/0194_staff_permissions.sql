-- A staff account's permissions are the sections and parts of the staff
-- site an admin ticked for it (lib/staff-sections.ts): a section by its
-- name, which opens every part in it, and a part as `section/part`. The code
-- holds the tree, so the column has no check of its own. Each account keeps
-- what it can open today; one with neither permission gets what a new
-- account gets, Press and Asks.
ALTER TABLE staff_accounts DROP CONSTRAINT staff_accounts_permissions_check;
UPDATE staff_accounts SET permissions = CASE
  WHEN 'admin' = ANY(permissions) THEN ARRAY['admin', 'outreach', 'politicians', 'supporters']
  WHEN 'supporters' = ANY(permissions) THEN ARRAY['outreach', 'politicians', 'supporters']
  ELSE ARRAY['outreach/press', 'politicians/asks'] END;
ALTER TABLE staff_accounts ALTER COLUMN permissions SET DEFAULT '{outreach/press,politicians/asks}';

-- A notification goes only to those who can open its part, so a part whose
-- people on All can no longer open it goes to every admin, who can open
-- every part, so each part has someone.
INSERT INTO deals_with (email, part)
SELECT a.email, p.part FROM staff_accounts a CROSS JOIN (VALUES
  ('supporters/campaigns'), ('supporters/broadcasts'), ('supporters/waiting-room'), ('politicians/mailings'),
  ('politicians/correspondence'), ('politicians/addresses-to-fix'), ('outreach/events'), ('outreach/conferences'),
  ('outreach/press'), ('admin/scheduled-jobs'), ('admin/errors')) p (part)
WHERE 'admin' = ANY(a.permissions) AND NOT EXISTS (
  SELECT 1 FROM deals_with d JOIN staff_accounts o ON o.email = d.email
  WHERE d.part = p.part AND o.permissions && ARRAY[p.part, split_part(p.part, '/', 1)])
ON CONFLICT DO NOTHING;
