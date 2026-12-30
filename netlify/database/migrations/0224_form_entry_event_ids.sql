-- Each event a form entry registered someone on comes with its Luma ID, as
-- well as its name, so a supporter's page can say which march it was: the
-- marches in one country share a form, and an event has no name here until
-- the Luma import has copied it.
CREATE OR REPLACE VIEW public.supporter_activity_form WITH (security_invoker='true') AS
 SELECT s.entry_id AS source_id,
    l.created_at AS at,
    'letter'::text AS kind,
    s.campaign AS title,
    p.name AS detail,
    ('/staff/politicians/people/'::text || p.id) AS href,
    l.status,
    NULL::jsonb AS luma,
    s.org_id
   FROM ((public.letters_from_supporters s
     JOIN public.letters l ON ((l.id = s.id)))
     JOIN public.notable_people p ON ((p.id = l.notable_person_id)))
UNION ALL
 SELECT s.entry_id AS source_id,
    l.replied_at AS at,
    'letter-replied'::text AS kind,
    s.campaign AS title,
    p.name AS detail,
    ('/staff/politicians/people/'::text || p.id) AS href,
    NULL::text AS status,
    NULL::jsonb AS luma,
    s.org_id
   FROM ((public.letters_from_supporters s
     JOIN public.letters l ON ((l.id = s.id)))
     JOIN public.notable_people p ON ((p.id = l.notable_person_id)))
  WHERE (l.replied_at IS NOT NULL)
UNION ALL
 SELECT f.id AS source_id,
    f.created_at AS at,
        CASE
            WHEN (f.form = 'whatsapp-community'::text) THEN 'whatsapp-joined'::text
            ELSE 'form-entry'::text
        END AS kind,
    f.form AS title,
    COALESCE(u.note, f.utm_source) AS detail,
    ('/staff/supporters/import-sign-ups/previous/'::text || u.id) AS href,
    NULL::text AS status,
    ( SELECT jsonb_agg(jsonb_build_object('eventId', g.event_id, 'event', COALESCE(v.name, g.event_id), 'status', g.status) ORDER BY v.start_at, g.event_id) AS jsonb_agg
           FROM (public.form_entry_luma g
             LEFT JOIN public.luma_events v ON (((v.id = g.event_id) AND (v.org_id = g.org_id))))
          WHERE (g.entry_id = f.id)) AS luma,
    f.org_id
   FROM ((public.form_entries f
     LEFT JOIN public.signup_upload_entries e ON ((e.entry_id = f.id)))
     LEFT JOIN public.signup_uploads u ON ((u.id = e.upload_id)))
  WHERE (NOT (EXISTS ( SELECT 1
           FROM public.letters_from_supporters s
          WHERE (s.entry_id = f.id))));
