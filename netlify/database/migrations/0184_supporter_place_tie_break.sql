-- Where a supporter is, as 0135 has it, with a fixed choice between two
-- candidates of the same rank and time, such as the days of a conference
-- someone registered for at once: the first by what they gave, then by the
-- place. Every column the view gives is in the order, so two reads always
-- agree.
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
            'city'::text,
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
            COALESCE(n.place, e.city) AS "coalesce",
            n.country,
            'event'::text,
            e.name
           FROM (((luma_guests g
             JOIN supporter_links k ON ((k.luma_user_id = g.user_id)))
             JOIN luma_events e ON ((e.id = g.event_id)))
             LEFT JOIN named_places n ON ((n.name = lower(TRIM(BOTH FROM e.city)))))
          WHERE ((e.latitude IS NOT NULL) AND (g.approval_status <> 'declined'::text) AND (NOT (e.tags && ARRAY['Big events'::text, 'Online'::text])))
        UNION ALL
         SELECT k.supporter_id,
            4,
            f.created_at,
            n.latitude,
            n.longitude,
            n.place,
            n.country,
            'group'::text,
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
