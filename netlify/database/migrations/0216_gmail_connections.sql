-- A Gmail connection belongs to one organisation (plans/organisations.md,
-- "Staff accounts" and phase 6b). staff_accounts is the one table every
-- organisation's queries see, so the connection moves to a table of its own
-- with an organisation, and the policy keeps each organisation's mailboxes
-- to it.

-- One row is a mailbox connected to the site at one organisation: the
-- refresh token Google gave, encrypted (lib/email/gmail-tokens.server.ts),
-- where reading it got to, and the name it sends as. A mailbox is connected
-- at one organisation only, so its address is unique. It's the connection of
-- the person's place at the organisation, so removing them there, or
-- deleting their account, disconnects it. Disconnecting deletes the row.
CREATE TABLE gmail_connections (
  email text NOT NULL UNIQUE,
  token bytea NOT NULL,
  connected_at timestamptz NOT NULL DEFAULT now(),
  history_id text NOT NULL,
  name text NOT NULL DEFAULT '',
  org_id smallint NOT NULL DEFAULT coalesce(nullif(current_setting('app.org', true), ''), '1')::smallint
    REFERENCES organisations,
  PRIMARY KEY (email, org_id),
  FOREIGN KEY (email, org_id) REFERENCES staff_permissions (email, org_id) ON DELETE CASCADE
);
ALTER TABLE gmail_connections ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY own_organisation ON gmail_connections
  USING (org_id = current_setting('app.org')::smallint)
  WITH CHECK (org_id = current_setting('app.org')::smallint);

-- Every connection is PauseAI UK's (1), whose staff they all are.
INSERT INTO gmail_connections (email, token, connected_at, history_id, name, org_id)
SELECT a.email, a.gmail_token, a.gmail_connected_at, a.gmail_history_id, coalesce(a.gmail_name, ''), 1
FROM staff_accounts a JOIN staff_permissions p ON p.email = a.email AND p.org_id = 1
WHERE a.gmail_token IS NOT NULL;

-- A notification about a disconnected Gmail is about the person's place at
-- the organisation, as it outlasts the connection.
DELETE FROM notifications n WHERE gmail_account IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM staff_permissions p WHERE p.email = n.gmail_account AND p.org_id = n.org_id);
ALTER TABLE notifications DROP CONSTRAINT notifications_gmail_account_fkey,
  ADD FOREIGN KEY (gmail_account, org_id) REFERENCES staff_permissions (email, org_id) ON DELETE CASCADE;

-- A staff account can be at any organisation's domain: logging in keeps to
-- each organisation's own (staffDomains, lib/organisations.ts).
ALTER TABLE staff_accounts DROP CONSTRAINT staff_accounts_email_pauseai,
  DROP CONSTRAINT staff_accounts_gmail_check,
  DROP COLUMN gmail_token, DROP COLUMN gmail_connected_at, DROP COLUMN gmail_history_id, DROP COLUMN gmail_name;
