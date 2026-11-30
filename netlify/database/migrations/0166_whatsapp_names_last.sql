-- A supporter's name is a WhatsApp profile name, from the community's
-- uploads or the waiting room, only when no other record gives one
-- (docs/domain-concepts.md, "Supporters").

CREATE OR REPLACE VIEW public.supporters_summary AS
 WITH ident AS (
         SELECT supporter_identity.supporter_id,
            (array_agg(supporter_identity.name ORDER BY (supporter_identity.source = ANY (ARRAY['whatsapp-community'::text, 'whatsapp-join'::text])), supporter_identity.seen_at DESC NULLS LAST, supporter_identity.name) FILTER (WHERE supporter_identity.name <> ''::text))[1] AS name,
            array_agg(DISTINCT supporter_identity.email ORDER BY supporter_identity.email) FILTER (WHERE supporter_identity.email IS NOT NULL) AS emails,
            array_agg(DISTINCT supporter_identity.source ORDER BY supporter_identity.source) AS sources
           FROM supporter_identity
          GROUP BY supporter_identity.supporter_id
        ), act AS (
         SELECT supporter_activity.supporter_id,
            bool_or(supporter_activity.kind = 'luma-contact'::text) AS luma_contact,
            max(supporter_activity.at) AS last_active_at,
            count(DISTINCT supporter_activity.href) FILTER (WHERE supporter_activity.kind = 'luma-registered'::text AND supporter_activity.detail <> 'declined'::text OR supporter_activity.kind = 'luma-hosted'::text)::integer AS events,
            count(*) FILTER (WHERE supporter_activity.kind = 'letter'::text)::integer AS letters
           FROM supporter_activity
          GROUP BY supporter_activity.supporter_id
        ), contact AS (
         SELECT supporter_contact.supporter_id,
            (array_agg(supporter_contact.phone ORDER BY supporter_contact.at DESC, supporter_contact.phone) FILTER (WHERE supporter_contact.phone IS NOT NULL))[1] AS phone,
            (array_agg(supporter_contact.postcode ORDER BY supporter_contact.at DESC, supporter_contact.postcode) FILTER (WHERE supporter_contact.postcode IS NOT NULL))[1] AS postcode
           FROM supporter_contact
          GROUP BY supporter_contact.supporter_id
        ), mem AS (
         SELECT DISTINCT k.supporter_id
           FROM supporter_links k
             JOIN civicrm_contacts c ON c.contact_id = k.civicrm_contact_id
          WHERE c.gone_at IS NULL
        ), ph AS (
         SELECT n.supporter_id,
            array_agg(n.number ORDER BY n.at DESC, n.number) AS phones
           FROM ( SELECT c.supporter_id,
                    c.phone AS number,
                    max(c.at) AS at
                   FROM supporter_contact c
                  WHERE c.phone IS NOT NULL
                  GROUP BY c.supporter_id, (c.phone)) n
          GROUP BY n.supporter_id
        )
 SELECT s.id,
    ident.name,
    ident.emails,
    contact.phone,
    contact.postcode,
    ident.sources,
    COALESCE(act.luma_contact, false) AND NOT (EXISTS ( SELECT 1
           FROM opt_outs o
          WHERE o.list = 'events'::text AND o.way = 'email'::text AND o.resubscribed_at IS NULL AND (o.address = ANY (ident.emails)))) AS luma_contact,
    s.first_seen_at,
    act.last_active_at,
    COALESCE(act.events, 0) AS events,
    COALESCE(act.letters, 0) AS letters,
    mem.supporter_id IS NOT NULL AS member,
    COALESCE(act.luma_contact, false) AS luma_follows,
    COALESCE(ph.phones, '{}'::text[]) AS phones
   FROM supporters s
     LEFT JOIN ident ON ident.supporter_id = s.id
     LEFT JOIN act ON act.supporter_id = s.id
     LEFT JOIN contact ON contact.supporter_id = s.id
     LEFT JOIN mem ON mem.supporter_id = s.id
     LEFT JOIN ph ON ph.supporter_id = s.id;

REFRESH MATERIALIZED VIEW supporters_list;
