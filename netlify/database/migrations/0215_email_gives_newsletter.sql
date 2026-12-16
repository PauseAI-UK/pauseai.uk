-- Whether giving an email on a form is a yes to the newsletter by email, tick
-- or no tick, as `number_gives_event_texts` says it for a number and event
-- texts. AI Treaty Now's march sign-up is one: in the US anyone who gives an
-- email can be emailed until they unsubscribe, and its tick is for texts.

ALTER TABLE forms ADD COLUMN email_gives_newsletter boolean NOT NULL DEFAULT false;

UPDATE forms SET email_gives_newsletter = true WHERE form = 'march-2027-02' AND org_id = 2;

-- Each entry of such a form is a yes to the newsletter by email, `gave-email`.
CREATE OR REPLACE VIEW consent_answers WITH (security_invoker = true) AS
 SELECT o.address,
    o.way,
    o.list AS topic,
    'said'::text AS kind,
    'no'::text AS send,
    'unsubscribed'::text AS reason,
    o.unsubscribed_at AS at,
    o.source
   FROM public.opt_outs o
  WHERE ((o.list = ANY (ARRAY['newsletter'::text, 'events'::text, 'volunteering'::text])) AND (o.resubscribed_at IS NULL))
UNION ALL
 SELECT o.address,
    o.way,
    'events'::text AS topic,
    'said'::text AS kind,
    'no'::text AS send,
    'unsubscribed'::text AS reason,
    o.unsubscribed_at AS at,
    o.source
   FROM public.opt_outs o
  WHERE ((o.list = 'newsletter'::text) AND (o.way = ANY (ARRAY['email'::text, 'text'::text])) AND (o.resubscribed_at IS NULL))
UNION ALL
 SELECT f.email_lower AS address,
    'email'::text AS way,
    'newsletter'::text AS topic,
    'said'::text AS kind,
    'yes'::text AS send,
    'asked'::text AS reason,
    f.created_at AS at,
    f.form AS source
   FROM (public.form_entries f
     JOIN public.forms m ON ((m.form = f.form)))
  WHERE (f.contact_consent AND m.yes_email AND (NOT m.stop_always_wins) AND (f.email IS NOT NULL))
UNION ALL
 SELECT f.phone AS address,
    'text'::text AS way,
    'newsletter'::text AS topic,
    'said'::text AS kind,
    'yes'::text AS send,
    'asked'::text AS reason,
    f.created_at AS at,
    f.form AS source
   FROM (public.form_entries f
     JOIN public.forms m ON ((m.form = f.form)))
  WHERE (f.contact_consent AND m.yes_text AND (NOT m.stop_always_wins) AND (f.phone IS NOT NULL))
UNION ALL
 SELECT f.email_lower AS address,
    'email'::text AS way,
    'newsletter'::text AS topic,
    'nothing'::text AS kind,
    'no'::text AS send,
    'declined'::text AS reason,
    f.created_at AS at,
    f.form AS source
   FROM (public.form_entries f
     JOIN public.forms m ON ((m.form = f.form)))
  WHERE ((NOT f.contact_consent) AND m.yes_email AND (f.email IS NOT NULL))
UNION ALL
 SELECT f.phone AS address,
    'text'::text AS way,
    'newsletter'::text AS topic,
    'nothing'::text AS kind,
    'no'::text AS send,
    'declined'::text AS reason,
    f.created_at AS at,
    f.form AS source
   FROM (public.form_entries f
     JOIN public.forms m ON ((m.form = f.form)))
  WHERE ((NOT f.contact_consent) AND m.yes_text AND (f.phone IS NOT NULL))
UNION ALL
 SELECT f.phone AS address,
    'text'::text AS way,
    'newsletter'::text AS topic,
    'said'::text AS kind,
    'yes'::text AS send,
    'asked'::text AS reason,
    min(f.created_at) AS at,
    f.form AS source
   FROM (public.form_entries f
     JOIN public.forms m ON ((m.form = f.form)))
  WHERE (f.contact_consent AND m.yes_text AND m.stop_always_wins AND (f.phone IS NOT NULL) AND (NOT (EXISTS ( SELECT 1
           FROM public.opt_outs o
          WHERE ((o.way = 'text'::text) AND (o.address = f.phone) AND (o.list = 'newsletter'::text) AND (o.resubscribed_at IS NULL))))))
  GROUP BY f.phone, f.form
UNION ALL
 SELECT f.email_lower AS address,
    'email'::text AS way,
    'newsletter'::text AS topic,
    'said'::text AS kind,
    'yes'::text AS send,
    'asked'::text AS reason,
    min(f.created_at) AS at,
    f.form AS source
   FROM (public.form_entries f
     JOIN public.forms m ON ((m.form = f.form)))
  WHERE (f.contact_consent AND m.yes_email AND m.stop_always_wins AND (f.email IS NOT NULL) AND (NOT (EXISTS ( SELECT 1
           FROM public.opt_outs o
          WHERE ((o.way = 'email'::text) AND (o.address = f.email_lower) AND (o.list = 'newsletter'::text) AND (o.resubscribed_at IS NULL))))))
  GROUP BY f.email_lower, f.form
UNION ALL
 SELECT p.address,
    p.way,
    p.topic,
    'said'::text AS kind,
    'yes'::text AS send,
    'chose'::text AS reason,
    p.chosen_at AS at,
    'preferences'::text AS source
   FROM public.preference_choices p
  WHERE (p.topic <> 'bulk'::text)
UNION ALL
 SELECT p.address,
    p.way,
    'newsletter'::text AS topic,
    'said'::text AS kind,
    'yes'::text AS send,
    'volunteered'::text AS reason,
    min(p.chosen_at) AS at,
    'preferences'::text AS source
   FROM public.preference_choices p
  WHERE ((p.topic = 'volunteering'::text) AND (p.way = ANY (ARRAY['email'::text, 'text'::text])) AND (NOT (EXISTS ( SELECT 1
           FROM public.opt_outs o
          WHERE ((o.way = p.way) AND (o.address = p.address) AND (o.list = 'newsletter'::text) AND (o.resubscribed_at IS NULL))))))
  GROUP BY p.address, p.way
UNION ALL
 SELECT c.email AS address,
    'email'::text AS way,
    'newsletter'::text AS topic,
    'said'::text AS kind,
    'yes'::text AS send,
    'member'::text AS reason,
    min(public.civicrm_joined_at(c.joined_date, c.first_seen_at)) AS at,
    'civicrm'::text AS source
   FROM public.civicrm_contacts c
  WHERE ((c.gone_at IS NULL) AND (c.newsletter <> 'unsubscribed'::text) AND (c.email IS NOT NULL))
  GROUP BY c.email
UNION ALL
 SELECT c.email AS address,
    'email'::text AS way,
    'volunteering'::text AS topic,
    'said'::text AS kind,
    'yes'::text AS send,
    'subscribed'::text AS reason,
    min(c.volunteer_updates_since) AS at,
    'civicrm'::text AS source
   FROM public.civicrm_contacts c
  WHERE ((c.gone_at IS NULL) AND (c.volunteer_updates = 'subscribed'::text) AND (c.email IS NOT NULL))
  GROUP BY c.email
UNION ALL
 SELECT c.phone AS address,
    t.way,
    t.topic,
        CASE
            WHEN v.volunteer THEN 'said'::text
            ELSE 'nothing'::text
        END AS kind,
        CASE
            WHEN v.volunteer THEN 'yes'::text
            ELSE 'no'::text
        END AS send,
        CASE
            WHEN v.volunteer THEN 'volunteered'::text
            ELSE 'not-volunteer'::text
        END AS reason,
    public.civicrm_joined_at(c.joined_date, c.first_seen_at) AS at,
    'civicrm'::text AS source
   FROM ((public.civicrm_contacts c
     CROSS JOIN LATERAL ( SELECT COALESCE(((c.intent = ANY (ARRAY['volunteer'::text, 'lead'::text])) OR ((c.intent IS NULL) AND (c.joined_date < '2026-06-30'::date))), false) AS volunteer) v)
     JOIN ( VALUES ('volunteering'::text,'call'::text), ('volunteering'::text,'text'::text), ('newsletter'::text,'text'::text)) t(topic, way) ON ((v.volunteer OR (t.topic = 'volunteering'::text))))
  WHERE ((c.gone_at IS NULL) AND (c.phone IS NOT NULL))
UNION ALL
 SELECT c.email AS address,
    'email'::text AS way,
    t.topic,
    'nothing'::text AS kind,
    'no'::text AS send,
    'left'::text AS reason,
    c.gone_at AS at,
    'civicrm'::text AS source
   FROM (public.civicrm_contacts c
     JOIN ( VALUES ('newsletter'::text), ('volunteering'::text)) t(topic) ON (((t.topic = 'newsletter'::text) OR (c.volunteer_updates <> 'not_on_list'::text))))
  WHERE ((c.gone_at IS NOT NULL) AND (c.email IS NOT NULL))
UNION ALL
 SELECT c.phone AS address,
    t.way,
    t.topic,
    'nothing'::text AS kind,
    'no'::text AS send,
    'left'::text AS reason,
    c.gone_at AS at,
    'civicrm'::text AS source
   FROM public.civicrm_contacts c,
    ( VALUES ('volunteering'::text,'call'::text), ('volunteering'::text,'text'::text), ('newsletter'::text,'text'::text)) t(topic, way)
  WHERE ((c.gone_at IS NOT NULL) AND (c.phone IS NOT NULL))
UNION ALL
 SELECT l.email AS address,
    'email'::text AS way,
    'events'::text AS topic,
    'said'::text AS kind,
    'yes'::text AS send,
    'following'::text AS reason,
    min(l.contact_since) AS at,
    'luma'::text AS source
   FROM public.luma_people l
  WHERE (l.contact_since IS NOT NULL)
  GROUP BY l.email
UNION ALL
 SELECT DISTINCT l.email AS address,
    'email'::text AS way,
    'events'::text AS topic,
    'nothing'::text AS kind,
    'no'::text AS send,
    'not-following'::text AS reason,
    NULL::timestamp with time zone AS at,
    'luma'::text AS source
   FROM public.luma_people l
UNION ALL
 SELECT g.phone AS address,
    'text'::text AS way,
    'events'::text AS topic,
    'said'::text AS kind,
        CASE
            WHEN bool_or((o.id IS NULL)) THEN 'yes'::text
            ELSE 'no'::text
        END AS send,
        CASE
            WHEN bool_or((o.id IS NULL)) THEN 'following'::text
            ELSE 'unsubscribed'::text
        END AS reason,
        CASE
            WHEN bool_or((o.id IS NULL)) THEN max(l.contact_since) FILTER (WHERE (o.id IS NULL))
            ELSE max(o.unsubscribed_at)
        END AS at,
    'luma'::text AS source
   FROM ((public.luma_guests g
     JOIN public.luma_people l ON (((l.user_id = g.user_id) AND (l.contact_since IS NOT NULL))))
     LEFT JOIN public.opt_outs o ON (((o.way = 'email'::text) AND (o.list = 'events'::text) AND (o.address = l.email) AND (o.resubscribed_at IS NULL))))
  WHERE (g.phone IS NOT NULL)
  GROUP BY g.phone
UNION ALL
 SELECT DISTINCT g.phone AS address,
    'text'::text AS way,
    'events'::text AS topic,
    'nothing'::text AS kind,
    'no'::text AS send,
    'not-following'::text AS reason,
    NULL::timestamp with time zone AS at,
    'luma'::text AS source
   FROM public.luma_guests g
  WHERE (g.phone IS NOT NULL)
UNION ALL
 SELECT f.phone AS address,
    'text'::text AS way,
    'events'::text AS topic,
    'said'::text AS kind,
    'yes'::text AS send,
    'gave-number'::text AS reason,
    f.created_at AS at,
    f.form AS source
   FROM (public.form_entries f
     JOIN public.forms m ON ((m.form = f.form)))
  WHERE (m.number_gives_event_texts AND (f.phone IS NOT NULL))
UNION ALL
 SELECT f.email_lower AS address,
    'email'::text AS way,
    'newsletter'::text AS topic,
    'said'::text AS kind,
    'yes'::text AS send,
    'gave-email'::text AS reason,
    f.created_at AS at,
    f.form AS source
   FROM (public.form_entries f
     JOIN public.forms m ON ((m.form = f.form)))
  WHERE (m.email_gives_newsletter AND (f.email IS NOT NULL));
