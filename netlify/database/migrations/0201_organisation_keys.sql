-- Each organisation's keys to outside services, and AI Treaty Now's first
-- staff (plans/organisations.md, "Each organisation's keys" and "Staff
-- accounts").

-- One row is an organisation's key to one service, such as Luma's, as an
-- admin pasted it into its Keys page: encrypted with ORG_KEYS_KEY
-- (lib/server/organisation-keys.server.ts), so a copy of the database, such
-- as a backup, can't use it.
CREATE TABLE organisation_keys (
  org_id smallint NOT NULL DEFAULT coalesce(nullif(current_setting('app.org', true), ''), '1')::smallint
    REFERENCES organisations,
  service text NOT NULL,
  secret bytea NOT NULL,
  set_by text NOT NULL,
  set_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (org_id, service)
);
ALTER TABLE organisation_keys ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY own_organisation ON organisation_keys
  USING (org_id = current_setting('app.org')::smallint)
  WITH CHECK (org_id = current_setting('app.org')::smallint);

-- The March for an AI Treaty's sign-ups so far went to no Luma event, as its
-- form had none. Each is marked as not yet added to the march's
-- (https://luma.com/7r1zcvgt), as one is when the organisation has no Luma
-- key, so the Luma import adds them once it has one.
INSERT INTO form_entry_luma (entry_id, event_id, status, org_id)
SELECT id, 'evt-bIbpR6iCtyjwORE', 'not-configured', 2 FROM form_entries
WHERE org_id = 2 AND form = 'march-2027-02'
  AND NOT EXISTS (SELECT 1 FROM form_entry_luma l WHERE l.entry_id = form_entries.id);

-- AI Treaty Now's staff pages open with PauseAI UK's people there: whoever
-- can open PauseAI UK's Supporters' People can open AI Treaty Now's, and
-- PauseAI UK's admins are its admins, so someone can add its staff. Ticks
-- are kept in alphabetical order, as the site keeps them.
INSERT INTO staff_permissions (email, permissions, org_id)
SELECT email, permissions, 2 FROM (
  SELECT email,
    array_remove(ARRAY[
      CASE WHEN permissions && ARRAY['admin', 'admin/accounts'] THEN 'admin' END,
      CASE WHEN permissions && ARRAY['supporters', 'supporters/people'] THEN 'supporters/people' END
    ], NULL) AS permissions
  FROM staff_permissions WHERE org_id = 1
) AS at_pauseai_uk
WHERE permissions <> '{}'
ON CONFLICT (email, org_id) DO NOTHING;

-- Its admins are on All for Scheduled jobs, the only part of its own that
-- has notifications, so someone hears of a job that fails.
INSERT INTO deals_with (email, part, org_id)
SELECT email, 'admin/scheduled-jobs', 2 FROM staff_permissions
WHERE org_id = 2 AND 'admin' = ANY (permissions)
ON CONFLICT DO NOTHING;
