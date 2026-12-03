-- Where an event is, as Luma gives it. `location` is Luma's
-- geo_address_json for the event, kept whole: the venue's name (`address`),
-- `full_address`, `city`, `region`, `country`, `description` and the maps'
-- place IDs; null for one online or with no location set.
-- `location_visibility` is who Luma shows it to: everyone, or only those
-- registered ("guests-only").
--
-- `city` and `region` are worked out from `location`, so they can't
-- disagree with it. Until the import reads an event again, its `location`
-- holds the city and region it had; one taken off Luma keeps just those.
-- The two views that read an event's city read it from `location`, so the
-- columns can be made again. The import running before this deploy can't
-- write the new columns, and fails until the deploy ends.
ALTER TABLE luma_events
  ADD COLUMN location jsonb CHECK (jsonb_typeof(location) = 'object'),
  ADD COLUMN location_visibility text NOT NULL DEFAULT 'public'
    CHECK (location_visibility IN ('public', 'guests-only'));

UPDATE luma_events SET location = jsonb_strip_nulls(jsonb_build_object('city', city, 'region', region))
WHERE city IS NOT NULL OR region IS NOT NULL;

CREATE OR REPLACE VIEW supporter_contact_luma AS
 SELECT g.user_id AS source_id,
    g.registered_at AS at,
    g.phone,
    g.postcode,
    e.latitude,
    e.longitude,
    (e.location ->> 'city') AS city
   FROM (luma_guests g
     JOIN luma_events e ON ((e.id = g.event_id)));

CREATE OR REPLACE VIEW supporter_place AS
 WITH candidates AS (
         SELECT c.supporter_id,
            1 AS rank,
            c.at,
            p.latitude,
            p.longitude,
            p.place,
            p.country,
            'postcode'::text AS basis,
            c.postcode AS given
           FROM (supporter_contact c
             JOIN postcode_places p ON ((p.postcode = upper(replace(c.postcode, ' '::text, ''::text)))))
          WHERE (p.latitude IS NOT NULL)
        UNION ALL
         SELECT c.supporter_id,
            2,
            c.at,
            n.latitude,
            n.longitude,
            n.place,
            n.country,
            'city'::text AS text,
            c.city
           FROM (supporter_contact c
             JOIN named_places n ON ((n.name = lower(TRIM(BOTH FROM c.city)))))
          WHERE ((c.source <> 'luma'::text) AND (n.latitude IS NOT NULL))
        UNION ALL
         SELECT k.supporter_id,
            3,
            g.registered_at,
            e.latitude,
            e.longitude,
            COALESCE(n.place, (e.location ->> 'city')) AS "coalesce",
            n.country,
            'event'::text AS text,
            e.name
           FROM (((luma_guests g
             JOIN supporter_links k ON ((k.luma_user_id = g.user_id)))
             JOIN luma_events e ON ((e.id = g.event_id)))
             LEFT JOIN named_places n ON ((n.name = lower(TRIM(BOTH FROM (e.location ->> 'city'))))))
          WHERE ((e.latitude IS NOT NULL) AND (g.approval_status <> 'declined'::text) AND (NOT (e.tags && ARRAY['Big events'::text, 'Online'::text])))
        UNION ALL
         SELECT k.supporter_id,
            4,
            f.created_at,
            n.latitude,
            n.longitude,
            n.place,
            n.country,
            'group'::text AS text,
            u.note
           FROM ((((form_entries f
             JOIN supporter_links k ON ((k.form_entry_id = f.id)))
             JOIN signup_upload_entries e ON ((e.entry_id = f.id)))
             JOIN signup_uploads u ON ((u.id = e.upload_id)))
             JOIN named_places n ON ((n.name = lower(TRIM(BOTH FROM u.town)))))
          WHERE (n.latitude IS NOT NULL)
        )
 SELECT DISTINCT ON (supporter_id) supporter_id,
    latitude,
    longitude,
    place,
    country,
    basis,
    given,
    at
   FROM candidates
  ORDER BY supporter_id, rank, at DESC, given, place, country, latitude, longitude;

ALTER TABLE luma_events DROP COLUMN city, DROP COLUMN region;
ALTER TABLE luma_events
  ADD COLUMN city text GENERATED ALWAYS AS (location ->> 'city') STORED,
  ADD COLUMN region text GENERATED ALWAYS AS (location ->> 'region') STORED;

-- The events list has no Place filter: saved filters of it keep the rest.
UPDATE saved_filters SET params = params - 'place' WHERE list = 'events' AND params ? 'place';
