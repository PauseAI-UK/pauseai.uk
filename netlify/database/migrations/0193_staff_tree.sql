-- The staff site is one tree of sections and parts (lib/staff-sections.ts),
-- and each kind of notification belongs to a part, named `section/part`,
-- in place of the seven categories. Choosing All, and not being emailed,
-- are kept by part. The code holds the list of parts, so the columns have
-- no check of their own. Every staff page's address starts with its part,
-- /staff/<section>/<part>/, so the links a view makes do too.

CREATE TEMP TABLE became (category text, part text);
INSERT INTO became VALUES
  ('campaigns', 'supporters/campaigns'), ('campaigns', 'politicians/addresses-to-fix'),
  ('mailings', 'politicians/mailings'), ('mailings', 'politicians/addresses-to-fix'),
  ('broadcasts', 'supporters/broadcasts'), ('waiting-room', 'supporters/waiting-room'),
  ('events', 'outreach/events'), ('events', 'outreach/conferences'), ('press', 'outreach/press'),
  ('technical', 'admin/errors'), ('technical', 'admin/scheduled-jobs'), ('technical', 'politicians/correspondence');

-- Each choice of a category becomes the same choice of each part its
-- notifications now belong to.
ALTER TABLE deals_with DROP CONSTRAINT deals_with_category_check;
ALTER TABLE deals_with RENAME COLUMN category TO part;
INSERT INTO deals_with (email, part) SELECT d.email, b.part FROM deals_with d JOIN became b ON b.category = d.part
  ON CONFLICT DO NOTHING;
DELETE FROM deals_with WHERE part IN (SELECT category FROM became);

ALTER TABLE not_emailed DROP CONSTRAINT not_emailed_category_check;
ALTER TABLE not_emailed RENAME COLUMN category TO part;
INSERT INTO not_emailed (email, part) SELECT n.email, b.part FROM not_emailed n JOIN became b ON b.category = n.part
  ON CONFLICT DO NOTHING;
DELETE FROM not_emailed WHERE part IN (SELECT category FROM became);

-- A part nobody chose All for goes to every admin, who can open every part,
-- so each part has someone.
INSERT INTO deals_with (email, part)
SELECT a.email, p.part FROM staff_accounts a CROSS JOIN (SELECT DISTINCT part FROM became) p
WHERE 'admin' = ANY(a.permissions) AND NOT EXISTS (SELECT 1 FROM deals_with d WHERE d.part = p.part)
ON CONFLICT DO NOTHING;

DROP TABLE became;

-- The sidebar's "new" tag: each page someone has seen becomes its part, so
-- none they've seen shows as new.
UPDATE staff_nav_seen SET page = n.part FROM (VALUES
  ('supporters', 'supporters/people'), ('campaigns', 'supporters/campaigns'), ('broadcasts', 'supporters/broadcasts'),
  ('supporterEmails', 'supporters/blocked-addresses'), ('signupUpload', 'supporters/import-sign-ups'),
  ('waitingRoom', 'supporters/waiting-room'), ('politicians', 'politicians/people'), ('asks', 'politicians/asks'),
  ('mailings', 'politicians/mailings'), ('emails', 'politicians/correspondence'),
  ('mpEmails', 'politicians/addresses-to-fix'), ('events', 'outreach/events'),
  ('conferences', 'outreach/conferences'), ('press', 'outreach/press'), ('import', 'admin/scheduled-jobs'),
  ('sentEmails', 'admin/sent-emails'), ('changes', 'admin/audit-log'), ('errors', 'admin/errors'),
  ('accounts', 'admin/accounts')) n (page, part)
WHERE staff_nav_seen.page = n.page;

-- A supporter's history links each letter to its politician's page and each
-- sign-up to its upload's, at their addresses in the tree.
CREATE OR REPLACE VIEW supporter_activity_form AS
 SELECT s.entry_id AS source_id,
    l.created_at AS at,
    'letter'::text AS kind,
    s.campaign AS title,
    p.name AS detail,
    ('/staff/politicians/people/'::text || p.id) AS href,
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
    ('/staff/politicians/people/'::text || p.id) AS href,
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
    ('/staff/supporters/import-sign-ups/previous/'::text || u.id) AS href,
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

