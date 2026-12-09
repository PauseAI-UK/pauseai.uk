-- Throwaway: can row-level security work on Netlify's database, and what
-- does it cost? Never merged. Each step that may be refused records what
-- happened in try_notes rather than failing the deploy.
CREATE TABLE public.try_notes (step text PRIMARY KEY, outcome text NOT NULL);

INSERT INTO try_notes
SELECT 'migration role', format('%s super=%s bypassrls=%s createrole=%s member_of=%s',
  r.rolname, r.rolsuper, r.rolbypassrls, r.rolcreaterole,
  (SELECT string_agg(g.rolname, ',') FROM pg_auth_members m JOIN pg_roles g ON g.oid = m.roleid WHERE m.member = r.oid))
FROM pg_roles r WHERE r.rolname = current_user;

DO $$
BEGIN
  CREATE ROLE try_app NOLOGIN NOBYPASSRLS;
  INSERT INTO try_notes VALUES ('create role', 'ok');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO try_notes VALUES ('create role', SQLERRM);
END $$;

DO $$
BEGIN
  EXECUTE format('GRANT try_app TO %I', current_user);
  INSERT INTO try_notes VALUES ('grant role to self', 'ok');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO try_notes VALUES ('grant role to self', SQLERRM);
END $$;

CREATE TABLE public.try_rls_things (
  organisation text NOT NULL,
  id bigint NOT NULL,
  label text NOT NULL,
  PRIMARY KEY (organisation, id)
);

INSERT INTO try_rls_things
SELECT (ARRAY['pauseai-uk', 'ai-treaty', 'germany'])[1 + n % 3], n, 'thing ' || n
FROM generate_series(1, 300000) n;

ANALYZE try_rls_things;

ALTER TABLE try_rls_things ENABLE ROW LEVEL SECURITY;
ALTER TABLE try_rls_things FORCE ROW LEVEL SECURITY;
CREATE POLICY own_organisation ON try_rls_things
  USING (organisation = current_setting('app.organisation'))
  WITH CHECK (organisation = current_setting('app.organisation'));

DO $$
BEGIN
  GRANT SELECT, INSERT ON try_rls_things TO try_app;
  INSERT INTO try_notes VALUES ('grant table', 'ok');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO try_notes VALUES ('grant table', SQLERRM);
END $$;

-- The same rows without a policy, for timing the plain query.
CREATE TABLE public.try_plain_things (LIKE try_rls_things INCLUDING ALL);
INSERT INTO try_plain_things
SELECT (ARRAY['pauseai-uk', 'ai-treaty', 'germany'])[1 + n % 3], n, 'thing ' || n
FROM generate_series(1, 300000) n;
ANALYZE try_plain_things;
