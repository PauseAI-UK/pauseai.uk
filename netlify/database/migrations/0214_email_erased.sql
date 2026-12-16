-- Every email of an erased supporter, hashed (email_hash()), so that a later
-- bulk upload holds it back rather than add them again. A paper sign-up or a
-- public form doesn't look: someone who fills one in again comes back on
-- purpose.
CREATE TABLE email_erased (
  email_hash text NOT NULL,
  org_id smallint NOT NULL DEFAULT coalesce(nullif(current_setting('app.org', true), ''), '1')::smallint
    REFERENCES organisations,
  PRIMARY KEY (email_hash, org_id)
);
ALTER TABLE email_erased ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY own_organisation ON email_erased
  USING (org_id = current_setting('app.org')::smallint)
  WITH CHECK (org_id = current_setting('app.org')::smallint);

-- An email is hashed lower-cased and trimmed, as it's matched.
CREATE FUNCTION email_hash(email text) RETURNS text
  LANGUAGE sql IMMUTABLE
  AS $$ SELECT encode(sha256(convert_to(lower(btrim(email)), 'UTF8')), 'hex') $$;
