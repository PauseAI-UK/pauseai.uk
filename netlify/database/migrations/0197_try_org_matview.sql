-- Throwaway: can the site read a materialised view through a view that keeps
-- to one organisation, and refresh it, as a role the policies apply to?
-- Each check raises an error naming itself if it fails, which fails the deploy.
CREATE ROLE try_q NOLOGIN NOBYPASSRLS;
DO $$ BEGIN EXECUTE format('GRANT try_q TO %I', current_user); END $$;

CREATE TABLE try_people (
  org_id smallint NOT NULL DEFAULT current_setting('app.org')::smallint,
  id bigint NOT NULL,
  name text NOT NULL,
  PRIMARY KEY (org_id, id)
);
INSERT INTO try_people VALUES (1, 1, 'ann'), (1, 2, 'bob'), (1, 3, 'cy'), (2, 4, 'di'), (2, 5, 'ed');
ALTER TABLE try_people ENABLE ROW LEVEL SECURITY;
ALTER TABLE try_people FORCE ROW LEVEL SECURITY;
CREATE POLICY own_organisation ON try_people
  USING (org_id = current_setting('app.org')::smallint)
  WITH CHECK (org_id = current_setting('app.org')::smallint);

-- A view over the table, as the supporters' views are, with the policies applying through it.
CREATE VIEW try_people_v WITH (security_invoker = true) AS SELECT org_id, id, upper(name) AS name FROM try_people;

-- The materialised view holds every organisation's rows, each with its org_id.
CREATE MATERIALIZED VIEW try_list AS SELECT * FROM try_people_v;
CREATE UNIQUE INDEX ON try_list (org_id, id);

-- What the site reads: the materialised view, kept to the transaction's organisation.
CREATE VIEW try_list_own AS SELECT * FROM try_list WHERE org_id = current_setting('app.org')::smallint;

GRANT SELECT, INSERT ON try_people TO try_q;
GRANT SELECT ON try_people_v, try_list_own TO try_q;
GRANT MAINTAIN ON try_list TO try_q;

DO $$
DECLARE
  n bigint;
  refused boolean := false;
BEGIN
  SELECT count(*) INTO n FROM try_list;
  IF n <> 5 THEN RAISE EXCEPTION 'check 1 failed: the materialised view was built with % rows, not all 5', n; END IF;

  PERFORM set_config('app.org', '2', true);
  SET LOCAL ROLE try_q;

  SELECT count(*) INTO n FROM try_list_own;
  IF n <> 2 THEN RAISE EXCEPTION 'check 2 failed: organisation 2 sees % rows through the view, not its 2', n; END IF;

  BEGIN
    PERFORM count(*) FROM try_list;
  EXCEPTION WHEN insufficient_privilege THEN refused := true;
  END;
  IF NOT refused THEN RAISE EXCEPTION 'check 3 failed: the role can read the materialised view itself'; END IF;

  INSERT INTO try_people (id, name) VALUES (6, 'flo');
  BEGIN
    REFRESH MATERIALIZED VIEW CONCURRENTLY try_list;
  EXCEPTION WHEN OTHERS THEN RAISE EXCEPTION 'check 4 failed: the role cannot refresh the materialised view: %', SQLERRM;
  END;

  SELECT count(*) INTO n FROM try_list_own;
  IF n <> 3 THEN RAISE EXCEPTION 'check 5 failed: after the refresh organisation 2 sees % rows, not its 3', n; END IF;

  PERFORM set_config('app.org', '1', true);
  SELECT count(*) INTO n FROM try_list_own;
  IF n <> 3 THEN RAISE EXCEPTION 'check 6 failed: a refresh run for organisation 2 left organisation 1 with % rows, not its 3', n; END IF;

  RESET ROLE;
END $$;
