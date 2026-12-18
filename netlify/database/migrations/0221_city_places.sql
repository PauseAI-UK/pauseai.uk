-- A city picked from the list of the world's cities, on a form that asks
-- for one, with where it is: one row a city, added the first time someone
-- picks it, as a town someone gives is kept once looked up (named_places).
-- The list itself is a file the database can't read
-- (data/geonames-cities.json), so this is what places someone who picked a
-- city, for the supporters list's Near filter. A city is known by the id
-- GeoNames gives it, as a name alone doesn't tell Paris in France from
-- Paris in Texas.
CREATE TABLE city_places (
  geonames_id integer NOT NULL,
  name text NOT NULL,
  -- Its country's two-letter code (ISO 3166).
  country text NOT NULL CHECK (country ~ '^[A-Z]{2}$'),
  latitude double precision NOT NULL,
  longitude double precision NOT NULL,
  org_id smallint NOT NULL DEFAULT coalesce(nullif(current_setting('app.org', true), ''), '1')::smallint
    REFERENCES organisations,
  PRIMARY KEY (geonames_id, org_id)
);
ALTER TABLE city_places ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY own_organisation ON city_places
  USING (org_id = current_setting('app.org')::smallint)
  WITH CHECK (org_id = current_setting('app.org')::smallint);

-- The city someone picked, on a form entry: someone outside the countries
-- whose postal codes place them. Its name is kept in `city` too, as a town
-- anyone types is, so the staff pages show it.
ALTER TABLE form_entries ADD COLUMN geonames_id integer,
  ADD FOREIGN KEY (geonames_id, org_id) REFERENCES city_places (geonames_id, org_id);

-- Someone who picked a city is placed by it, as by a town they gave: after
-- their postcode, and before an event they registered for.
CREATE OR REPLACE VIEW supporter_place WITH (security_invoker = true) AS
 WITH candidates AS (
         SELECT c.supporter_id,
            1 AS rank,
            c.at,
            p.latitude,
            p.longitude,
            p.place,
            p.region,
            'postcode'::text AS basis,
            c.postcode AS given
           FROM (supporter_contact c
             JOIN postcode_places p ON (((p.postcode = upper(replace(c.postcode, ' '::text, ''::text))) AND (p.org_id = c.org_id))))
          WHERE (p.latitude IS NOT NULL)
        UNION ALL
         SELECT c.supporter_id,
            2,
            c.at,
            n.latitude,
            n.longitude,
            n.place,
            n.region,
            'city'::text AS text,
            c.city
           FROM (supporter_contact c
             JOIN named_places n ON (((n.name = lower(TRIM(BOTH FROM c.city))) AND (n.org_id = c.org_id))))
          WHERE ((c.source <> 'luma'::text) AND (n.latitude IS NOT NULL))
        UNION ALL
         SELECT k.supporter_id,
            2,
            f.created_at,
            p.latitude,
            p.longitude,
            p.name,
            NULL::text,
            'city'::text,
            f.city
           FROM ((form_entries f
             JOIN supporter_links k ON (((k.form_entry_id = f.id) AND (k.org_id = f.org_id))))
             JOIN city_places p ON (((p.geonames_id = f.geonames_id) AND (p.org_id = f.org_id))))
        UNION ALL
         SELECT k.supporter_id,
            3,
            g.registered_at,
            e.latitude,
            e.longitude,
            COALESCE(n.place, (e.location ->> 'city'::text)) AS "coalesce",
            n.region,
            'event'::text AS text,
            e.name
           FROM (((luma_guests g
             JOIN supporter_links k ON (((k.luma_user_id = g.user_id) AND (k.org_id = g.org_id))))
             JOIN luma_events e ON (((e.id = g.event_id) AND (e.org_id = g.org_id))))
             LEFT JOIN named_places n ON (((n.name = lower(TRIM(BOTH FROM (e.location ->> 'city'::text)))) AND (n.org_id = e.org_id))))
          WHERE ((e.latitude IS NOT NULL) AND (g.approval_status <> 'declined'::text) AND (NOT (e.tags && ARRAY['Big events'::text])))
        )
 SELECT DISTINCT ON (supporter_id) supporter_id,
    latitude,
    longitude,
    place,
    region,
    basis,
    given,
    at
   FROM candidates
  ORDER BY supporter_id, rank, at DESC, given, place, region, latitude, longitude;
