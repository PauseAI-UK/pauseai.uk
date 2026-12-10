-- What a staff member can open belongs to an organisation (plans/organisations.md,
-- "Staff accounts"). staff_accounts keeps the person, the same at every
-- organisation; staff_permissions holds what an admin ticked for them at each
-- organisation, one row for each organisation they work in. Every account's
-- permissions are PauseAI UK's (1).

CREATE TABLE staff_permissions (
  email text NOT NULL REFERENCES staff_accounts ON DELETE CASCADE,
  permissions text[] NOT NULL,
  org_id smallint NOT NULL DEFAULT coalesce(nullif(current_setting('app.org', true), ''), '1')::smallint
    REFERENCES organisations,
  PRIMARY KEY (email, org_id)
);
ALTER TABLE staff_permissions ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY own_organisation ON staff_permissions
  USING (org_id = current_setting('app.org')::smallint)
  WITH CHECK (org_id = current_setting('app.org')::smallint);

INSERT INTO staff_permissions (email, permissions, org_id) SELECT email, permissions, 1 FROM staff_accounts;

ALTER TABLE staff_accounts DROP COLUMN permissions;
