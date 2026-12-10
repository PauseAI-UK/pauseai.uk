-- Every row belongs to an organisation (plans/organisations.md, lib/organisations.ts),
-- and the site's queries see only their organisation's rows.
--
-- Each table but organisations, staff_accounts and staff_sessions gets an
-- org_id, and row-level security limits a query to the rows of the
-- organisation its transaction names in the setting app.org. The policies
-- apply to the role the site's queries run as, site_queries, which
-- lib/server/db.server.ts switches to at the start of every transaction. The
-- database's owner, who runs the migrations, has BYPASSRLS and sees every
-- organisation's rows. Every row there is now becomes PauseAI UK's (1).

-- The organisations, by the ids in lib/organisations.ts.
CREATE TABLE organisations (id smallint PRIMARY KEY);
INSERT INTO organisations (id) VALUES (1), (2);

-- The role the site's queries run as. A role belongs to the whole server, so
-- it may already be there from another database, and another database's
-- migration may be making it at the same moment.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'site_queries') THEN
    CREATE ROLE site_queries NOLOGIN NOBYPASSRLS;
  END IF;
EXCEPTION WHEN duplicate_object OR unique_violation THEN
  NULL;
END $$;

-- The owner can switch to it, without taking on its rights otherwise.
-- Netlify's owner isn't a superuser, and making a role gives its maker only
-- the right to grant it.
DO $$
BEGIN
  EXECUTE format('GRANT site_queries TO %I WITH SET TRUE, INHERIT FALSE', current_user);
END $$;

-- Netlify's read-only role, which the nightly backup's pg_dump and staff's
-- read-only queries use, reads every organisation's rows. Without it,
-- pg_dump stops at the first table with a policy.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'netlifydb_readonly') THEN
    ALTER ROLE netlifydb_readonly BYPASSRLS;
  END IF;
END $$;

-- Each table's column, its default and its policy. The first default gives
-- every row there now to PauseAI UK without rewriting the table. The second
-- fills in the transaction's organisation, so the site's inserts needn't
-- name it; with none set it's PauseAI UK, as for the code that runs between
-- this migration and its deploy going live, which sets nothing.
DO $$
DECLARE
  each_table text;
BEGIN
  FOREACH each_table IN ARRAY ARRAY[
    'ask_kind_statuses', 'ask_statuses', 'asks', 'audit_log', 'broadcast_answers', 'broadcast_headers',
    'broadcast_message_events', 'broadcast_messages', 'broadcast_replies', 'campaign_letters', 'campaigns',
    'civicrm_contacts', 'civicrm_erased', 'civicrm_updates', 'conference_events', 'conference_signups',
    'conferences', 'deals_with', 'email_blocks', 'email_problems', 'email_sends', 'event_docs', 'event_owners',
    'form_entries', 'form_entry_luma', 'forms', 'import_runs', 'job_presses', 'letter_answers', 'letter_events',
    'letter_relays', 'letter_replies', 'letters', 'letters_from_pauseai', 'letters_from_supporters',
    'luma_erased', 'luma_event_hosts', 'luma_events', 'luma_guests', 'luma_import_state', 'luma_people',
    'mailing_attachments', 'mailings', 'named_places', 'not_emailed', 'notable_people', 'notes',
    'notification_sends', 'notifications', 'one_off_erased', 'one_off_messages', 'one_off_thread_people',
    'one_off_threads', 'opt_outs', 'politician_addresses', 'politician_domains', 'politicians',
    'postcode_places', 'preference_choices', 'preference_links', 'press_coverage', 'press_finds',
    'press_outlets', 'press_search', 'press_sources', 'proxies', 'saved_filters', 'signup_upload_entries',
    'signup_uploads', 'staff_nav_seen', 'supporter_links', 'supporter_merges', 'supporters', 'text_pictures',
    'unmatched_mail', 'waiting_room', 'waiting_room_links', 'waiting_room_messages', 'watchers',
    'whatsapp_erased', 'whatsapp_template_variants', 'whatsapp_templates', 'whatsapp_unreachable'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ADD COLUMN org_id smallint NOT NULL DEFAULT 1 REFERENCES organisations', each_table);
    EXECUTE format($sql$ALTER TABLE %I ALTER COLUMN org_id
      SET DEFAULT coalesce(nullif(current_setting('app.org', true), ''), '1')::smallint$sql$, each_table);
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY', each_table);
    EXECUTE format($sql$CREATE POLICY own_organisation ON %I
      USING (org_id = current_setting('app.org')::smallint)
      WITH CHECK (org_id = current_setting('app.org')::smallint)$sql$, each_table);
  END LOOP;
END $$;

-- An error kept with no organisation is shown to every organisation's
-- staff: one from outside any request, or from an organisation without an
-- errors page of its own.
ALTER TABLE errors_seen ADD COLUMN org_id smallint REFERENCES organisations;
ALTER TABLE errors_seen ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY own_organisation ON errors_seen
  USING (org_id IS NULL OR org_id = current_setting('app.org')::smallint)
  WITH CHECK (org_id IS NULL OR org_id = current_setting('app.org')::smallint);

-- Postgres won't use an index on a worked-out value, such as lower(email) or
-- details->>'id', for a query that row-level security limits: the function
-- isn't one it trusts to run before the policy (leakproof). So the values
-- that queries look rows up by are columns of their own, worked out by
-- Postgres as a row is written, with plain indexes.

-- The politician an audit log entry is about, and the address, an email
-- address or a phone number, it blocks or unblocks: a stopgap for a politician's history, which the audit
-- log holds (investments/politician-history.md).
ALTER TABLE audit_log
  ADD COLUMN politician_id bigint GENERATED ALWAYS AS (
    CASE WHEN (CASE WHEN action IN ('add politician', 'edit politician', 'remove politician', 'delete politician')
                    THEN details->>'id' ELSE details->>'politicianId' END) ~ '^[0-9]{1,18}$'
         THEN (CASE WHEN action IN ('add politician', 'edit politician', 'remove politician', 'delete politician')
                    THEN details->>'id' ELSE details->>'politicianId' END)::bigint END
  ) STORED,
  ADD COLUMN email_address text GENERATED ALWAYS AS (
    CASE WHEN action IN ('block address', 'unblock address') THEN details->>'address' END
  ) STORED;
COMMENT ON COLUMN audit_log.politician_id IS
  'A stopgap: the politician the entry is about, while their history is kept in the audit log (investments/politician-history.md).';
COMMENT ON COLUMN audit_log.email_address IS
  'A stopgap: the address, an email address or a phone number, the entry blocks or unblocks, while a politician''s history is kept in the audit log (investments/politician-history.md).';
DROP INDEX audit_log_status_sets, audit_log_address_adds, audit_log_politician_edits, audit_log_address_blocks;
CREATE INDEX audit_log_politician ON audit_log (politician_id) WHERE politician_id IS NOT NULL;
CREATE INDEX audit_log_email_address ON audit_log (email_address) WHERE email_address IS NOT NULL;

-- A form entry's and a politician's email, trimmed and in lower case, as
-- they're looked up.
ALTER TABLE form_entries ADD COLUMN email_lower text GENERATED ALWAYS AS (lower(trim(email))) STORED;
DROP INDEX form_entries_email;
CREATE INDEX form_entries_email ON form_entries (email_lower);
ALTER TABLE notable_people ADD COLUMN email_lower text GENERATED ALWAYS AS (lower(email)) STORED;
DROP INDEX notable_people_email;
CREATE INDEX notable_people_email ON notable_people (email_lower);

-- What each form entry answered about email, which contact_permission()
-- looks up by address, reads the entry's address as the column has it.
CREATE OR REPLACE VIEW consent_answers AS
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
  WHERE (f.contact_consent AND m.yes_email AND (f.email IS NOT NULL))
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
  WHERE (m.number_gives_event_texts AND (f.phone IS NOT NULL));


-- An index production's queries have never used.
DROP INDEX one_off_messages_addresses;

-- The kept supporters list is a materialised view, which can't have a policy
-- and is rebuilt whole by the owner, who sees every organisation's rows. So
-- it keeps each organisation's rows with their org_id, as
-- supporters_list_all, which the site's role can't read. supporters_list is
-- an ordinary view of the transaction's organisation's rows of it, which
-- runs as the owner, so the queries that read it are as they were.
--
-- The views it's built from name the organisation in each join on an
-- outside service's id (a Luma user's or event's, a CiviCRM contact's) or a
-- typed value (an address, a postcode, a place's name): one that didn't
-- would count another organisation's records on a supporter's row while the
-- owner rebuilds it. A join on the site's own ids (a supporter's, a form
-- entry's, a letter's, a politician's, an upload's) can't cross
-- organisations, as each id is one row's.
DROP VIEW supporters_listed;
DROP FUNCTION supporters_added();
DROP MATERIALIZED VIEW supporters_list;

CREATE OR REPLACE VIEW supporter_activity_civicrm AS
 SELECT c.contact_id AS source_id,
    civicrm_joined_at(c.joined_date, c.first_seen_at) AS at,
    'member-joined'::text AS kind,
    c.intent AS title,
    NULL::text AS detail,
    NULL::text AS href,
    NULL::text AS status,
    c.org_id
   FROM civicrm_contacts c
  WHERE c.gone_at IS NULL
UNION ALL
 SELECT c.contact_id AS source_id,
    c.gone_at AS at,
    'member-left'::text AS kind,
    NULL::text AS title,
    NULL::text AS detail,
    NULL::text AS href,
    NULL::text AS status,
    c.org_id
   FROM civicrm_contacts c
  WHERE c.gone_at IS NOT NULL;

CREATE OR REPLACE VIEW supporter_activity_form AS
 SELECT s.entry_id AS source_id,
    l.created_at AS at,
    'letter'::text AS kind,
    s.campaign AS title,
    p.name AS detail,
    '/staff/politicians/people/'::text || p.id AS href,
    l.status,
    NULL::jsonb AS luma,
    s.org_id
   FROM letters_from_supporters s
     JOIN letters l ON l.id = s.id
     JOIN notable_people p ON p.id = l.notable_person_id
UNION ALL
 SELECT s.entry_id AS source_id,
    l.replied_at AS at,
    'letter-replied'::text AS kind,
    s.campaign AS title,
    p.name AS detail,
    '/staff/politicians/people/'::text || p.id AS href,
    NULL::text AS status,
    NULL::jsonb AS luma,
    s.org_id
   FROM letters_from_supporters s
     JOIN letters l ON l.id = s.id
     JOIN notable_people p ON p.id = l.notable_person_id
  WHERE l.replied_at IS NOT NULL
UNION ALL
 SELECT f.id AS source_id,
    f.created_at AS at,
        CASE
            WHEN f.form = 'whatsapp-community'::text THEN 'whatsapp-joined'::text
            ELSE 'form-entry'::text
        END AS kind,
    f.form AS title,
    COALESCE(u.note, f.utm_source) AS detail,
    '/staff/supporters/import-sign-ups/previous/'::text || u.id AS href,
    NULL::text AS status,
    ( SELECT jsonb_agg(jsonb_build_object('event', COALESCE(v.name, g.event_id), 'status', g.status) ORDER BY v.start_at, g.event_id) AS jsonb_agg
           FROM form_entry_luma g
             LEFT JOIN luma_events v ON v.id = g.event_id AND v.org_id = g.org_id
          WHERE g.entry_id = f.id) AS luma,
    f.org_id
   FROM form_entries f
     LEFT JOIN signup_upload_entries e ON e.entry_id = f.id
     LEFT JOIN signup_uploads u ON u.id = e.upload_id
  WHERE NOT (EXISTS ( SELECT 1
           FROM letters_from_supporters s
          WHERE s.entry_id = f.id));

CREATE OR REPLACE VIEW supporter_activity AS
 SELECT k.supporter_id,
    'luma'::text AS source,
    p.contact_since AS at,
    'luma-contact'::text AS kind,
    NULL::text AS title,
    NULL::text AS detail,
    NULL::text AS href,
    NULL::text AS status,
    NULL::jsonb AS luma,
    k.org_id
   FROM luma_people p
     JOIN supporter_links k ON k.luma_user_id = p.user_id AND k.org_id = p.org_id
  WHERE p.contact_since IS NOT NULL
UNION ALL
 SELECT k.supporter_id,
    'luma'::text AS source,
    g.registered_at AS at,
    'luma-registered'::text AS kind,
    e.name AS title,
    g.approval_status AS detail,
    'https://luma.com/'::text || e.url AS href,
    NULL::text AS status,
    NULL::jsonb AS luma,
    k.org_id
   FROM luma_guests g
     JOIN luma_events e ON e.id = g.event_id AND e.org_id = g.org_id
     JOIN supporter_links k ON k.luma_user_id = g.user_id AND k.org_id = g.org_id
  WHERE g.removed_at IS NULL
UNION ALL
 SELECT k.supporter_id,
    f.form AS source,
    a.at,
    a.kind,
    a.title,
    a.detail,
    a.href,
    a.status,
    a.luma,
    k.org_id
   FROM supporter_activity_form a
     JOIN supporter_links k ON k.form_entry_id = a.source_id
     JOIN form_entries f ON f.id = a.source_id
UNION ALL
 SELECT k.supporter_id,
    o.source,
    o.unsubscribed_at AS at,
    'opted-out'::text AS kind,
    o.list AS title,
    o.address AS detail,
    NULL::text AS href,
    NULL::text AS status,
    NULL::jsonb AS luma,
    k.org_id
   FROM opt_outs o
     JOIN ( SELECT DISTINCT supporter_links.supporter_id,
            supporter_links.matched_value,
            supporter_links.org_id
           FROM supporter_links) k ON k.matched_value = o.address AND k.org_id = o.org_id
UNION ALL
 SELECT k.supporter_id,
    o.source,
    o.resubscribed_at AS at,
    'resubscribed'::text AS kind,
    o.list AS title,
    o.address AS detail,
    NULL::text AS href,
    NULL::text AS status,
    NULL::jsonb AS luma,
    k.org_id
   FROM opt_outs o
     JOIN ( SELECT DISTINCT supporter_links.supporter_id,
            supporter_links.matched_value,
            supporter_links.org_id
           FROM supporter_links) k ON k.matched_value = o.address AND k.org_id = o.org_id
  WHERE o.resubscribed_at IS NOT NULL
UNION ALL
 SELECT k.supporter_id,
    'luma'::text AS source,
    COALESCE(h.added_at, e.created_at, e.first_seen_at) AS at,
    'luma-hosted'::text AS kind,
    e.name AS title,
    NULL::text AS detail,
    'https://luma.com/'::text || e.url AS href,
    NULL::text AS status,
    NULL::jsonb AS luma,
    k.org_id
   FROM luma_event_hosts h
     JOIN luma_events e ON e.id = h.event_id AND e.org_id = h.org_id
     JOIN supporter_links k ON k.luma_user_id = h.user_id AND k.org_id = h.org_id
UNION ALL
 SELECT k.supporter_id,
    'civicrm'::text AS source,
    a.at,
    a.kind,
    a.title,
    a.detail,
    a.href,
    a.status,
    NULL::jsonb AS luma,
    k.org_id
   FROM supporter_activity_civicrm a
     JOIN supporter_links k ON k.civicrm_contact_id = a.source_id AND k.org_id = a.org_id
  WHERE a.kind <> 'member-left'::text OR NOT (EXISTS ( SELECT 1
           FROM supporter_links o
             JOIN civicrm_contacts c ON c.contact_id = o.civicrm_contact_id AND c.org_id = o.org_id
          WHERE o.supporter_id = k.supporter_id AND c.gone_at IS NULL));

CREATE OR REPLACE VIEW supporter_contact_civicrm AS
 SELECT contact_id AS source_id,
    civicrm_joined_at(joined_date, first_seen_at) AS at,
    phone,
    postal_code AS postcode,
    NULL::double precision AS latitude,
    NULL::double precision AS longitude,
    city,
    NULL::text AS address_first_line,
    org_id
   FROM civicrm_contacts c
  WHERE gone_at IS NULL;

CREATE OR REPLACE VIEW supporter_contact_form AS
 SELECT id AS source_id,
    created_at AS at,
    phone,
    postcode,
    NULL::double precision AS latitude,
    NULL::double precision AS longitude,
    city,
    address_first_line,
    org_id
   FROM form_entries f;

CREATE OR REPLACE VIEW supporter_contact_luma AS
 SELECT g.user_id AS source_id,
    g.registered_at AS at,
    g.phone,
    g.postcode,
    e.latitude,
    e.longitude,
    e.location ->> 'city'::text AS city,
    g.address_first_line,
    g.org_id
   FROM luma_guests g
     JOIN luma_events e ON e.id = g.event_id AND e.org_id = g.org_id;

CREATE OR REPLACE VIEW supporter_contact AS
 SELECT k.supporter_id,
    'luma'::text AS source,
    c.at,
    c.phone,
    c.postcode,
    c.latitude,
    c.longitude,
    c.city,
    c.address_first_line,
    k.org_id
   FROM supporter_contact_luma c
     JOIN supporter_links k ON k.luma_user_id = c.source_id AND k.org_id = c.org_id
UNION ALL
 SELECT k.supporter_id,
    f.form AS source,
    c.at,
    c.phone,
    c.postcode,
    c.latitude,
    c.longitude,
    c.city,
    c.address_first_line,
    k.org_id
   FROM supporter_contact_form c
     JOIN supporter_links k ON k.form_entry_id = c.source_id
     JOIN form_entries f ON f.id = c.source_id
UNION ALL
 SELECT k.supporter_id,
    'civicrm'::text AS source,
    c.at,
    c.phone,
    c.postcode,
    c.latitude,
    c.longitude,
    c.city,
    c.address_first_line,
    k.org_id
   FROM supporter_contact_civicrm c
     JOIN supporter_links k ON k.civicrm_contact_id = c.source_id AND k.org_id = c.org_id;

CREATE OR REPLACE VIEW supporter_source_civicrm AS
 SELECT contact_id AS source_id,
    email,
        CASE
            WHEN gone_at IS NULL THEN concat_ws(' '::text, NULLIF(btrim(first_name), ''::text), NULLIF(btrim(last_name), ''::text))
            ELSE ''::text
        END AS name,
    civicrm_joined_at(joined_date, first_seen_at) AS seen_at,
    org_id
   FROM civicrm_contacts c;

CREATE OR REPLACE VIEW supporter_source_form AS
 SELECT id AS source_id,
    email_lower AS email,
    name,
    created_at AS seen_at,
    org_id
   FROM form_entries f;

CREATE OR REPLACE VIEW supporter_source_luma AS
 SELECT user_id AS source_id,
    email,
    name,
    LEAST(contact_since, ( SELECT min(g.registered_at) AS min
           FROM luma_guests g
          WHERE g.user_id = p.user_id AND g.org_id = p.org_id)) AS seen_at,
    org_id
   FROM luma_people p;

CREATE OR REPLACE VIEW supporter_identity AS
 SELECT k.supporter_id,
    'luma'::text AS source,
    s.email,
    s.name,
    s.seen_at,
    k.org_id
   FROM supporter_source_luma s
     JOIN supporter_links k ON k.luma_user_id = s.source_id AND k.org_id = s.org_id
UNION ALL
 SELECT k.supporter_id,
    f.form AS source,
    s.email,
    s.name,
    s.seen_at,
    k.org_id
   FROM supporter_source_form s
     JOIN supporter_links k ON k.form_entry_id = s.source_id
     JOIN form_entries f ON f.id = s.source_id
UNION ALL
 SELECT k.supporter_id,
    'civicrm'::text AS source,
    s.email,
    s.name,
    s.seen_at,
    k.org_id
   FROM supporter_source_civicrm s
     JOIN supporter_links k ON k.civicrm_contact_id = s.source_id AND k.org_id = s.org_id;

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
           FROM supporter_contact c
             JOIN postcode_places p ON p.postcode = upper(replace(c.postcode, ' '::text, ''::text)) AND p.org_id = c.org_id
          WHERE p.latitude IS NOT NULL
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
           FROM supporter_contact c
             JOIN named_places n ON n.name = lower(TRIM(BOTH FROM c.city)) AND n.org_id = c.org_id
          WHERE c.source <> 'luma'::text AND n.latitude IS NOT NULL
        UNION ALL
         SELECT k.supporter_id,
            3,
            g.registered_at,
            e.latitude,
            e.longitude,
            COALESCE(n.place, e.location ->> 'city'::text) AS "coalesce",
            n.country,
            'event'::text AS text,
            e.name
           FROM luma_guests g
             JOIN supporter_links k ON k.luma_user_id = g.user_id AND k.org_id = g.org_id
             JOIN luma_events e ON e.id = g.event_id AND e.org_id = g.org_id
             LEFT JOIN named_places n ON n.name = lower(TRIM(BOTH FROM e.location ->> 'city'::text)) AND n.org_id = e.org_id
          WHERE e.latitude IS NOT NULL AND g.approval_status <> 'declined'::text AND NOT e.tags && ARRAY['Big events'::text, 'Online'::text]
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
           FROM form_entries f
             JOIN supporter_links k ON k.form_entry_id = f.id
             JOIN signup_upload_entries e ON e.entry_id = f.id
             JOIN signup_uploads u ON u.id = e.upload_id
             JOIN named_places n ON n.name = lower(TRIM(BOTH FROM u.town)) AND n.org_id = u.org_id
          WHERE n.latitude IS NOT NULL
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

CREATE OR REPLACE VIEW supporters_summary AS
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
             JOIN civicrm_contacts c ON c.contact_id = k.civicrm_contact_id AND c.org_id = k.org_id
          WHERE c.gone_at IS NULL
        ), ph AS (
         SELECT n.supporter_id,
            array_agg(n.number ORDER BY n.at DESC, n.number) AS phones
           FROM ( SELECT c.supporter_id,
                    c.phone AS number,
                    max(c.at) AS at
                   FROM supporter_contact c
                  WHERE c.phone IS NOT NULL
                  GROUP BY c.supporter_id, c.phone) n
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
          WHERE o.list = 'events'::text AND o.way = 'email'::text AND o.resubscribed_at IS NULL AND o.address = ANY (ident.emails) AND o.org_id = s.org_id)) AS luma_contact,
    s.first_seen_at,
    act.last_active_at,
    COALESCE(act.events, 0) AS events,
    COALESCE(act.letters, 0) AS letters,
    mem.supporter_id IS NOT NULL AS member,
    COALESCE(act.luma_contact, false) AS luma_follows,
    COALESCE(ph.phones, '{}'::text[]) AS phones,
    s.org_id
   FROM supporters s
     LEFT JOIN ident ON ident.supporter_id = s.id
     LEFT JOIN act ON act.supporter_id = s.id
     LEFT JOIN contact ON contact.supporter_id = s.id
     LEFT JOIN mem ON mem.supporter_id = s.id
     LEFT JOIN ph ON ph.supporter_id = s.id;

CREATE MATERIALIZED VIEW supporters_list_all AS
 SELECT s.id,
    s.name,
    s.emails,
    newest.email,
    s.phone,
    s.postcode,
    s.sources,
    s.luma_follows,
    s.first_seen_at,
    s.last_active_at,
    s.events,
    s.letters,
    s.member,
    sp.place,
    sp.basis,
    sp.given,
    sp.country,
    sp.latitude,
    sp.longitude,
    s.phones,
    s.org_id
   FROM supporters_summary s
     LEFT JOIN supporter_place sp ON sp.supporter_id = s.id
     LEFT JOIN ( SELECT DISTINCT ON (i.supporter_id) i.supporter_id,
            i.email
           FROM supporter_identity i
          WHERE i.email IS NOT NULL
          ORDER BY i.supporter_id, i.seen_at DESC NULLS LAST, i.email) newest ON newest.supporter_id = s.id;
CREATE UNIQUE INDEX supporters_list_id ON supporters_list_all (id);
CREATE INDEX supporters_list_active ON supporters_list_all (org_id, last_active_at DESC NULLS LAST, id DESC);

CREATE VIEW supporters_list AS
 SELECT id, name, emails, email, phone, postcode, sources, luma_follows, first_seen_at, last_active_at, events,
   letters, member, place, basis, given, country, latitude, longitude, phones
 FROM supporters_list_all
 WHERE org_id = current_setting('app.org')::smallint;

-- Those added since the list was last rebuilt, worked out as it's read.
CREATE FUNCTION supporters_added() RETURNS SETOF supporters_list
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
      sp.place, sp.basis, sp.given, sp.country, sp.latitude, sp.longitude, s.phones
    FROM supporters_summary s LEFT JOIN supporter_place sp ON sp.supporter_id = s.id
    WHERE s.id = added;
  END LOOP;
END
$$;

CREATE VIEW supporters_listed WITH (security_invoker = true) AS
 SELECT * FROM supporters_list
UNION ALL
 SELECT * FROM supporters_added();

-- Rebuilds the list as its owner, for the site's role, which can't. While
-- pages go on reading the old one, once it has been built at all.
CREATE FUNCTION refresh_supporters_list() RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
    AS $$
BEGIN
  IF (SELECT relispopulated FROM pg_class WHERE oid = 'supporters_list_all'::regclass) THEN
    REFRESH MATERIALIZED VIEW CONCURRENTLY supporters_list_all;
  ELSE
    REFRESH MATERIALIZED VIEW supporters_list_all;
  END IF;
END
$$;
REVOKE ALL ON FUNCTION refresh_supporters_list() FROM PUBLIC;

-- Every view keeps to the organisation of whoever reads it, as its tables'
-- policies apply to the reader, not to the view's owner. supporters_list is
-- the one that runs as the owner, and keeps to the organisation itself.
ALTER VIEW consent_answers SET (security_invoker = true);
ALTER VIEW consent_stops SET (security_invoker = true);
ALTER VIEW contact_permissions SET (security_invoker = true);
ALTER VIEW contact_unsubscribes SET (security_invoker = true);
ALTER VIEW email_permissions SET (security_invoker = true);
ALTER VIEW phone_permissions SET (security_invoker = true);
ALTER VIEW supporter_activity SET (security_invoker = true);
ALTER VIEW supporter_activity_civicrm SET (security_invoker = true);
ALTER VIEW supporter_activity_form SET (security_invoker = true);
ALTER VIEW supporter_contact SET (security_invoker = true);
ALTER VIEW supporter_contact_civicrm SET (security_invoker = true);
ALTER VIEW supporter_contact_form SET (security_invoker = true);
ALTER VIEW supporter_contact_luma SET (security_invoker = true);
ALTER VIEW supporter_first_seen SET (security_invoker = true);
ALTER VIEW supporter_identity SET (security_invoker = true);
ALTER VIEW supporter_place SET (security_invoker = true);
ALTER VIEW supporter_source_civicrm SET (security_invoker = true);
ALTER VIEW supporter_source_form SET (security_invoker = true);
ALTER VIEW supporter_source_luma SET (security_invoker = true);
ALTER VIEW supporters_summary SET (security_invoker = true);

-- What the site's role can do: read and write every table and view, use
-- every sequence and run every function, and the same for those made later.
-- Never the list's materialised view, which holds every organisation's rows.
GRANT USAGE ON SCHEMA public TO site_queries;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO site_queries;
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO site_queries;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO site_queries;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO site_queries;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO site_queries;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO site_queries;
REVOKE ALL ON supporters_list_all FROM site_queries;
