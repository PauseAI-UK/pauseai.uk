-- A place's region: a UK nation, or a US state by its two-letter code
-- ("CA"), as the column holds both (lib/organisations.ts, regionsOf()).
-- The views and the function that pass it on call it the same.
ALTER TABLE postcode_places RENAME COLUMN country TO region;
ALTER TABLE named_places RENAME COLUMN country TO region;
ALTER VIEW supporter_place RENAME COLUMN country TO region;
ALTER MATERIALIZED VIEW supporters_list_all RENAME COLUMN country TO region;
ALTER VIEW supporters_list RENAME COLUMN country TO region;
ALTER VIEW supporters_listed RENAME COLUMN country TO region;

CREATE OR REPLACE FUNCTION supporters_added() RETURNS SETOF supporters_list
    LANGUAGE plpgsql STABLE ROWS 10
    AS $$
DECLARE
  newest_kept bigint := (SELECT coalesce(max(l.id), 0) FROM supporters_list l);
  added bigint;
BEGIN
  FOR added IN SELECT n.id FROM supporters n WHERE n.id > newest_kept ORDER BY n.id LOOP
    RETURN QUERY
    SELECT s.id, s.name, s.emails,
      (SELECT i.email FROM supporter_identity i WHERE i.supporter_id = s.id AND i.email IS NOT NULL
       ORDER BY i.seen_at DESC NULLS LAST, i.email LIMIT 1),
      s.phone, s.postcode, s.sources, s.luma_follows, s.first_seen_at, s.last_active_at, s.events, s.letters, s.member,
      sp.place, sp.basis, sp.given, sp.region, sp.latitude, sp.longitude, s.phones
    FROM supporters_summary s LEFT JOIN supporter_place sp ON sp.supporter_id = s.id
    WHERE s.id = added;
  END LOOP;
END
$$;

-- An event places those who registered for it unless it's a big event,
-- which people come to from far away: PauseAI UK's tag for one. An event
-- held online has no position, so it places no one anyway.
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
        UNION ALL
         SELECT k.supporter_id,
            4,
            f.created_at,
            n.latitude,
            n.longitude,
            n.place,
            n.region,
            'group'::text AS text,
            u.note
           FROM ((((form_entries f
             JOIN supporter_links k ON ((k.form_entry_id = f.id)))
             JOIN signup_upload_entries e ON ((e.entry_id = f.id)))
             JOIN signup_uploads u ON ((u.id = e.upload_id)))
             JOIN named_places n ON (((n.name = lower(TRIM(BOTH FROM u.town))) AND (n.org_id = u.org_id))))
          WHERE (n.latitude IS NOT NULL)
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
