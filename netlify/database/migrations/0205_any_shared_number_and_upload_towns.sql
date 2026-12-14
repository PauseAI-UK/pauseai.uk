-- Two supporters who gave the same phone number are one person, whatever
-- the number (docs/domain-concepts.md, "Supporters"). Only a UK mobile or a
-- WhatsApp member's number made them one before, which left someone with a
-- mobile from abroad as two.
CREATE OR REPLACE FUNCTION public.merge_supporters_by_phone(only_for bigint[] DEFAULT NULL::bigint[]) RETURNS SETOF bigint
    LANGUAGE plpgsql ROWS 10
    AS $$
DECLARE
  numbers text[];
  pair record;
  merged boolean;
BEGIN
  IF only_for IS NOT NULL THEN
    numbers := (SELECT array_agg(DISTINCT c.phone) FROM supporter_contact c
                WHERE c.supporter_id = ANY(only_for) AND c.phone IS NOT NULL);
    IF numbers IS NULL THEN
      RETURN;
    END IF;
  END IF;
  LOOP
    merged := false;
    FOR pair IN
      WITH held AS (
        SELECT DISTINCT c.supporter_id, c.phone FROM supporter_contact c
        WHERE c.phone IS NOT NULL AND (numbers IS NULL OR c.phone = ANY(numbers))
      )
      SELECT a.supporter_id AS from_id, min(b.supporter_id) AS into_id
      FROM held a JOIN held b ON b.phone = a.phone AND b.supporter_id < a.supporter_id
      GROUP BY a.supporter_id ORDER BY a.supporter_id DESC
    LOOP
      UPDATE supporter_links SET supporter_id = pair.into_id WHERE supporter_id = pair.from_id;
      UPDATE broadcast_messages m SET supporter_id = NULL, address = NULL, merge_values = NULL
      WHERE m.supporter_id = pair.from_id
        AND EXISTS (SELECT 1 FROM broadcast_messages o WHERE o.supporter_id = pair.into_id AND o.mailing_id = m.mailing_id);
      UPDATE broadcast_messages SET supporter_id = pair.into_id WHERE supporter_id = pair.from_id;
      UPDATE notes SET supporter_id = pair.into_id WHERE supporter_id = pair.from_id;
      UPDATE supporter_merges SET into_id = pair.into_id WHERE into_id = pair.from_id;
      INSERT INTO supporter_merges (from_id, into_id) VALUES (pair.from_id, pair.into_id);
      DELETE FROM supporters WHERE id = pair.from_id;
      merged := true;
      RETURN NEXT pair.into_id;
    END LOOP;
    EXIT WHEN NOT merged;
  END LOOP;
END
$$;

-- A WhatsApp group's town is on each of its members' entries, as the town
-- a person gave on any form is, so it places them as that does. The
-- upload's own column stays until the code that reads it during a deploy
-- has gone.
UPDATE form_entries f SET city = u.town
FROM signup_upload_entries x JOIN signup_uploads u ON u.id = x.upload_id AND u.org_id = x.org_id
WHERE x.entry_id = f.id AND x.org_id = f.org_id AND u.town IS NOT NULL AND f.city IS NULL;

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
