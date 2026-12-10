-- Gives a restored database the role the site's queries run as, and its
-- rights, which a restore with --no-privileges leaves out. The site switches
-- to site_queries at the start of every transaction
-- (lib/server/db.server.ts), so without these every query it makes fails.
-- The rights are migration 0197's (netlify/database/migrations/). Run it as
-- the user the site will connect as, after restore-sequences.sql.

-- A role belongs to the whole server, so it may already be there.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'site_queries') THEN
    CREATE ROLE site_queries NOLOGIN NOBYPASSRLS;
  END IF;
END $$;

-- The site's user can switch to it, without taking on its rights otherwise.
DO $$
BEGIN
  EXECUTE format('GRANT site_queries TO %I WITH SET TRUE, INHERIT FALSE', current_user);
END $$;

GRANT USAGE ON SCHEMA public TO site_queries;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO site_queries;
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO site_queries;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO site_queries;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO site_queries;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO site_queries;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO site_queries;

-- Every organisation's kept supporters list, which the site reads only
-- through the view supporters_list, and rebuilds only through
-- refresh_supporters_list(), which runs as the owner.
DO $$
BEGIN
  IF to_regclass('public.supporters_list_all') IS NOT NULL THEN
    REVOKE ALL ON public.supporters_list_all FROM site_queries;
  END IF;
  IF to_regprocedure('public.refresh_supporters_list()') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.refresh_supporters_list() FROM PUBLIC;
  END IF;
END $$;
