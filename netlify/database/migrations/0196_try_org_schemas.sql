-- Throwaway: does Netlify apply a migration that makes schemas, loops over
-- them, and moves a table between them? Never merged.
CREATE SCHEMA try_a;
CREATE SCHEMA try_b;

DO $$
DECLARE
  org text;
BEGIN
  FOREACH org IN ARRAY ARRAY['try_a', 'try_b'] LOOP
    EXECUTE format('CREATE TABLE %I.things (id bigint PRIMARY KEY, label text NOT NULL)', org);
    EXECUTE format('INSERT INTO %I.things VALUES (1, %L)', org, org);
  END LOOP;
END $$;

CREATE TABLE public.try_moved (id bigint PRIMARY KEY);
INSERT INTO public.try_moved VALUES (42);
ALTER TABLE public.try_moved SET SCHEMA try_b;
