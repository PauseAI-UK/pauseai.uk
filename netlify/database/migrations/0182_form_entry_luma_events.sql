-- A form entry can register its sender on several Luma events, such as a
-- conference's days: a row of what Luma said for each.
ALTER TABLE form_entry_luma DROP CONSTRAINT form_entry_luma_pkey;
ALTER TABLE form_entry_luma ADD PRIMARY KEY (entry_id, event_id);

-- An entry is still one line of a supporter's history. `luma` lists the
-- events it registered them on, each by its name (its ID before the import
-- has copied it) with what Luma said, in the order the events start.
CREATE OR REPLACE VIEW supporter_activity_form AS
 SELECT s.entry_id AS source_id,
    l.created_at AS at,
    'letter'::text AS kind,
    s.campaign AS title,
    p.name AS detail,
    ('/staff/politicians/'::text || p.id) AS href,
    l.status,
    NULL::jsonb AS luma
   FROM ((letters_from_supporters s
     JOIN letters l ON ((l.id = s.id)))
     JOIN notable_people p ON ((p.id = l.notable_person_id)))
UNION ALL
 SELECT s.entry_id AS source_id,
    l.replied_at AS at,
    'letter-replied'::text AS kind,
    s.campaign AS title,
    p.name AS detail,
    ('/staff/politicians/'::text || p.id) AS href,
    NULL::text AS status,
    NULL::jsonb AS luma
   FROM ((letters_from_supporters s
     JOIN letters l ON ((l.id = s.id)))
     JOIN notable_people p ON ((p.id = l.notable_person_id)))
  WHERE (l.replied_at IS NOT NULL)
UNION ALL
 SELECT f.id AS source_id,
    f.created_at AS at,
    CASE WHEN f.form = 'whatsapp-community' THEN 'whatsapp-joined' ELSE 'form-entry' END AS kind,
    f.form AS title,
    COALESCE(u.note, f.utm_source) AS detail,
    ('/staff/supporters/import/previous/'::text || u.id) AS href,
    NULL::text AS status,
    (SELECT jsonb_agg(jsonb_build_object('event', COALESCE(v.name, g.event_id), 'status', g.status)
         ORDER BY v.start_at, g.event_id)
       FROM form_entry_luma g LEFT JOIN luma_events v ON v.id = g.event_id
      WHERE g.entry_id = f.id) AS luma
   FROM ((form_entries f
     LEFT JOIN signup_upload_entries e ON ((e.entry_id = f.id)))
     LEFT JOIN signup_uploads u ON ((u.id = e.upload_id)))
  WHERE (NOT (EXISTS ( SELECT 1
           FROM letters_from_supporters s
          WHERE (s.entry_id = f.id))));

CREATE OR REPLACE VIEW supporter_activity AS
 SELECT k.supporter_id,
    'luma'::text AS source,
    p.contact_since AS at,
    'luma-contact'::text AS kind,
    NULL::text AS title,
    NULL::text AS detail,
    NULL::text AS href,
    NULL::text AS status,
    NULL::jsonb AS luma
   FROM (luma_people p
     JOIN supporter_links k ON ((k.luma_user_id = p.user_id)))
  WHERE (p.contact_since IS NOT NULL)
UNION ALL
 SELECT k.supporter_id,
    'luma'::text AS source,
    g.registered_at AS at,
    'luma-registered'::text AS kind,
    e.name AS title,
    g.approval_status AS detail,
    ('https://luma.com/'::text || e.url) AS href,
    NULL::text AS status,
    NULL::jsonb AS luma
   FROM ((luma_guests g
     JOIN luma_events e ON ((e.id = g.event_id)))
     JOIN supporter_links k ON ((k.luma_user_id = g.user_id)))
  WHERE (g.removed_at IS NULL)
UNION ALL
 SELECT k.supporter_id,
    f.form AS source,
    a.at,
    a.kind,
    a.title,
    a.detail,
    a.href,
    a.status,
    a.luma
   FROM ((supporter_activity_form a
     JOIN supporter_links k ON ((k.form_entry_id = a.source_id)))
     JOIN form_entries f ON ((f.id = a.source_id)))
UNION ALL
 SELECT k.supporter_id,
    o.source,
    o.unsubscribed_at AS at,
    'opted-out'::text AS kind,
    o.list AS title,
    o.address AS detail,
    NULL::text AS href,
    NULL::text AS status,
    NULL::jsonb AS luma
   FROM (opt_outs o
     JOIN ( SELECT DISTINCT supporter_links.supporter_id,
            supporter_links.matched_value
           FROM supporter_links) k ON ((k.matched_value = o.address)))
UNION ALL
 SELECT k.supporter_id,
    o.source,
    o.resubscribed_at AS at,
    'resubscribed'::text AS kind,
    o.list AS title,
    o.address AS detail,
    NULL::text AS href,
    NULL::text AS status,
    NULL::jsonb AS luma
   FROM (opt_outs o
     JOIN ( SELECT DISTINCT supporter_links.supporter_id,
            supporter_links.matched_value
           FROM supporter_links) k ON ((k.matched_value = o.address)))
  WHERE (o.resubscribed_at IS NOT NULL)
UNION ALL
 SELECT k.supporter_id,
    'luma'::text AS source,
    COALESCE(h.added_at, e.created_at, e.first_seen_at) AS at,
    'luma-hosted'::text AS kind,
    e.name AS title,
    NULL::text AS detail,
    ('https://luma.com/'::text || e.url) AS href,
    NULL::text AS status,
    NULL::jsonb AS luma
   FROM ((luma_event_hosts h
     JOIN luma_events e ON ((e.id = h.event_id)))
     JOIN supporter_links k ON ((k.luma_user_id = h.user_id)))
UNION ALL
 SELECT k.supporter_id,
    'civicrm'::text AS source,
    a.at,
    a.kind,
    a.title,
    a.detail,
    a.href,
    a.status,
    NULL::jsonb AS luma
   FROM (supporter_activity_civicrm a
     JOIN supporter_links k ON ((k.civicrm_contact_id = a.source_id)))
  WHERE ((a.kind <> 'member-left'::text) OR (NOT (EXISTS ( SELECT 1
           FROM (supporter_links o
             JOIN civicrm_contacts c ON ((c.contact_id = o.civicrm_contact_id)))
          WHERE ((o.supporter_id = k.supporter_id) AND (c.gone_at IS NULL))))));
