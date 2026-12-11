-- A login is at one organisation's address, so its session is that
-- organisation's, as every other table's rows are: an organisation's
-- Accounts page lists and ends only the sessions at its own address. Every
-- session open now becomes PauseAI UK's. One begun at aitreaty.now is then
-- never found there, as its cookie is sent only to aitreaty.now, so its
-- staff member logs in there again.
ALTER TABLE staff_sessions ADD COLUMN org_id smallint NOT NULL DEFAULT 1 REFERENCES organisations;
ALTER TABLE staff_sessions ALTER COLUMN org_id
  SET DEFAULT coalesce(nullif(current_setting('app.org', true), ''), '1')::smallint;
ALTER TABLE staff_sessions ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY own_organisation ON staff_sessions
  USING (org_id = current_setting('app.org')::smallint)
  WITH CHECK (org_id = current_setting('app.org')::smallint);

-- When someone last logged in and was last seen is kept for each
-- organisation, on their row there. The times kept so far are PauseAI UK's.
ALTER TABLE staff_permissions ADD COLUMN last_login_at timestamptz, ADD COLUMN last_seen_at timestamptz;
UPDATE staff_permissions p SET last_login_at = a.last_login_at, last_seen_at = a.last_seen_at
FROM staff_accounts a WHERE a.email = p.email AND p.org_id = 1;
ALTER TABLE staff_accounts DROP COLUMN last_login_at, DROP COLUMN last_seen_at;
