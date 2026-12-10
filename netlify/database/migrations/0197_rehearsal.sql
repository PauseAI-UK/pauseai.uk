-- A rehearsal on a deploy preview's database, never merged: whether Netlify's
-- roles allow what row-level security for organisations needs. Each step
-- keeps what happened in rehearsal_results, which /api/rehearsal shows, and
-- none stops the migration, as the deploy's log can't be read from outside
-- Netlify.

CREATE TABLE rehearsal_results (
  step integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  what text NOT NULL,
  ok boolean NOT NULL,
  said text
);

INSERT INTO rehearsal_results (what, ok, said)
SELECT 'who runs the migration', true,
  format('current_user %s, session_user %s, transaction %s', current_user, session_user, pg_current_xact_id());

INSERT INTO rehearsal_results (what, ok, said)
SELECT 'the next statement''s transaction (the same number means one transaction around the migration)', true,
  pg_current_xact_id()::text;

-- The site's role, which the policies apply to.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'site_queries') THEN
    CREATE ROLE site_queries NOLOGIN NOBYPASSRLS;
  END IF;
  INSERT INTO rehearsal_results (what, ok) VALUES ('create the role site_queries', true);
EXCEPTION WHEN OTHERS THEN
  INSERT INTO rehearsal_results (what, ok, said) VALUES ('create the role site_queries', false, SQLERRM);
END $$;

-- Whoever makes a role is its admin but can't switch to it until granted SET.
DO $$
BEGIN
  EXECUTE format('GRANT site_queries TO %I WITH SET TRUE, INHERIT FALSE', current_user);
  INSERT INTO rehearsal_results (what, ok) VALUES ('let the owner switch to site_queries', true);
EXCEPTION WHEN OTHERS THEN
  INSERT INTO rehearsal_results (what, ok, said) VALUES ('let the owner switch to site_queries', false, SQLERRM);
END $$;

-- The read-only role, which the nightly backup's pg_dump connects as, skips the policies.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'netlifydb_readonly') THEN
    ALTER ROLE netlifydb_readonly BYPASSRLS;
    INSERT INTO rehearsal_results (what, ok, said)
    SELECT 'give netlifydb_readonly BYPASSRLS', rolbypassrls, format('rolbypassrls is now %s', rolbypassrls)
    FROM pg_roles WHERE rolname = 'netlifydb_readonly';
  ELSE
    INSERT INTO rehearsal_results (what, ok, said) VALUES ('give netlifydb_readonly BYPASSRLS', false, 'no such role here');
  END IF;
EXCEPTION WHEN OTHERS THEN
  INSERT INTO rehearsal_results (what, ok, said) VALUES ('give netlifydb_readonly BYPASSRLS', false, SQLERRM);
END $$;

-- A table of two organisations' rows, with the plan's column, default and policy.
DO $$
BEGIN
  CREATE TABLE rehearsal_rows (
    id integer PRIMARY KEY,
    org_id smallint NOT NULL DEFAULT COALESCE(NULLIF(current_setting('app.org', true), ''), '1')::smallint,
    note text NOT NULL
  );
  INSERT INTO rehearsal_rows (id, org_id, note) VALUES (1, 1, 'one'), (2, 2, 'two');
  GRANT SELECT, INSERT, UPDATE, DELETE ON rehearsal_rows TO site_queries;
  ALTER TABLE rehearsal_rows ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
  CREATE POLICY own_organisation ON rehearsal_rows
    USING (org_id = current_setting('app.org')::smallint)
    WITH CHECK (org_id = current_setting('app.org')::smallint);
  CREATE VIEW rehearsal_view_invoker WITH (security_invoker = true) AS SELECT id, org_id, note FROM rehearsal_rows;
  CREATE VIEW rehearsal_view_owner AS SELECT id, org_id, note FROM rehearsal_rows;
  GRANT SELECT ON rehearsal_view_invoker, rehearsal_view_owner TO site_queries;
  INSERT INTO rehearsal_results (what, ok) VALUES ('make a table with a policy, forced on its owner too', true);
EXCEPTION WHEN OTHERS THEN
  INSERT INTO rehearsal_results (what, ok, said) VALUES ('make a table with a policy, forced on its owner too', false, SQLERRM);
END $$;

DO $$
DECLARE seen integer;
BEGIN
  SELECT count(*) INTO seen FROM rehearsal_rows;
  INSERT INTO rehearsal_results (what, ok, said) VALUES ('the owner still sees both organisations'' rows', seen = 2, format('%s rows', seen));
EXCEPTION WHEN OTHERS THEN
  INSERT INTO rehearsal_results (what, ok, said) VALUES ('the owner still sees both organisations'' rows', false, SQLERRM);
END $$;

-- As the backup's pg_dump reads: the read-only role, with row_security off, which fails rather than skip a row.
DO $$
DECLARE seen integer;
BEGIN
  EXECUTE format('GRANT netlifydb_readonly TO %I WITH SET TRUE, INHERIT FALSE', current_user);
  SET LOCAL ROLE netlifydb_readonly;
  SET LOCAL row_security = off;
  SELECT count(*) INTO seen FROM rehearsal_rows;
  RESET row_security;
  RESET ROLE;
  INSERT INTO rehearsal_results (what, ok, said) VALUES ('the read-only role reads both, as pg_dump does', seen = 2, format('%s rows', seen));
EXCEPTION WHEN OTHERS THEN
  INSERT INTO rehearsal_results (what, ok, said) VALUES ('the read-only role reads both, as pg_dump does', false, SQLERRM);
END $$;

DO $$
DECLARE seen integer; through_invoker integer; through_owner integer; changed integer; filed smallint;
BEGIN
  PERFORM set_config('app.org', '2', true);
  SET LOCAL ROLE site_queries;
  SELECT count(*) INTO seen FROM rehearsal_rows;
  SELECT count(*) INTO through_invoker FROM rehearsal_view_invoker;
  SELECT count(*) INTO through_owner FROM rehearsal_view_owner;
  UPDATE rehearsal_rows SET note = 'changed' WHERE id = 1;
  GET DIAGNOSTICS changed = ROW_COUNT;
  INSERT INTO rehearsal_rows (id, note) VALUES (3, 'three') RETURNING org_id INTO filed;
  RESET ROLE;
  PERFORM set_config('app.org', '', true);
  INSERT INTO rehearsal_results (what, ok, said) VALUES (
    'site_queries, as organisation 2, sees and writes only its own',
    seen = 1 AND through_invoker = 1 AND changed = 0 AND filed = 2,
    format('%s rows, %s through an invoker''s view, %s through an owner''s view, %s of organisation 1''s changed, a new row filed under %s',
      seen, through_invoker, through_owner, changed, filed));
EXCEPTION WHEN OTHERS THEN
  INSERT INTO rehearsal_results (what, ok, said) VALUES ('site_queries, as organisation 2, sees and writes only its own', false, SQLERRM);
END $$;

DO $$
BEGIN
  PERFORM set_config('app.org', '2', true);
  SET LOCAL ROLE site_queries;
  INSERT INTO rehearsal_rows (id, org_id, note) VALUES (4, 1, 'another''s');
  RESET ROLE;
  INSERT INTO rehearsal_results (what, ok, said) VALUES ('site_queries can''t file a row under another organisation', false, 'the insert went in');
EXCEPTION WHEN insufficient_privilege THEN
  INSERT INTO rehearsal_results (what, ok, said) VALUES ('site_queries can''t file a row under another organisation', true, SQLERRM);
WHEN OTHERS THEN
  INSERT INTO rehearsal_results (what, ok, said) VALUES ('site_queries can''t file a row under another organisation', false, SQLERRM);
END $$;

DO $$
DECLARE seen integer;
BEGIN
  PERFORM set_config('app.org', '', true);
  SET LOCAL ROLE site_queries;
  SELECT count(*) INTO seen FROM rehearsal_rows;
  RESET ROLE;
  INSERT INTO rehearsal_results (what, ok, said) VALUES ('site_queries with no organisation fails', false, format('%s rows', seen));
EXCEPTION WHEN OTHERS THEN
  INSERT INTO rehearsal_results (what, ok, said) VALUES ('site_queries with no organisation fails', true, SQLERRM);
END $$;

-- Tables made from now on are the site's role's to read and write without a grant each.
DO $$
BEGIN
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO site_queries;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE ON SEQUENCES TO site_queries;
  CREATE TABLE rehearsal_later (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY);
  INSERT INTO rehearsal_results (what, ok, said) VALUES (
    'default privileges reach a table made later',
    has_table_privilege('site_queries', 'rehearsal_later', 'SELECT, INSERT, UPDATE, DELETE'),
    format('site_queries on rehearsal_later: %s', has_table_privilege('site_queries', 'rehearsal_later', 'SELECT, INSERT, UPDATE, DELETE')));
EXCEPTION WHEN OTHERS THEN
  INSERT INTO rehearsal_results (what, ok, said) VALUES ('default privileges reach a table made later', false, SQLERRM);
END $$;

-- The site's role can't refresh a materialised view it doesn't own, so a function of the owner's does it.
CREATE FUNCTION rehearsal_refresh() RETURNS void
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
  AS $$ BEGIN EXECUTE 'REFRESH MATERIALIZED VIEW CONCURR' || 'ENTLY supporters_list'; END $$;
REVOKE ALL ON FUNCTION rehearsal_refresh() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION rehearsal_refresh() TO site_queries;

DO $$
BEGIN
  IF NOT (SELECT ispopulated FROM pg_matviews WHERE matviewname = 'supporters_list') THEN
    REFRESH MATERIALIZED VIEW supporters_list;
  END IF;
  PERFORM set_config('app.org', '1', true);
  SET LOCAL ROLE site_queries;
  PERFORM rehearsal_refresh();
  RESET ROLE;
  PERFORM set_config('app.org', '', true);
  INSERT INTO rehearsal_results (what, ok) VALUES ('site_queries refreshes the supporters list through the owner''s function', true);
EXCEPTION WHEN OTHERS THEN
  INSERT INTO rehearsal_results (what, ok, said) VALUES ('site_queries refreshes the supporters list through the owner''s function', false, SQLERRM);
END $$;

DO $$
BEGIN
  PERFORM set_config('app.org', '1', true);
  SET LOCAL ROLE site_queries;
  EXECUTE 'REFRESH MATERIALIZED VIEW CONCURR' || 'ENTLY supporters_list';
  RESET ROLE;
  INSERT INTO rehearsal_results (what, ok, said) VALUES ('site_queries can''t refresh it directly', false, 'the refresh ran');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO rehearsal_results (what, ok, said) VALUES ('site_queries can''t refresh it directly', true, SQLERRM);
END $$;

GRANT SELECT ON rehearsal_results TO site_queries;
