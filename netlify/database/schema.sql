-- The database schema, as the migrations in netlify/database/migrations/
-- leave it. Generated, for reference only: nothing runs this file, and
-- Netlify applies only the migrations.
--
-- Don't edit it by hand. To change the schema, add a migration, then run
--   npm run db:schema
-- and commit this file with the migration, so the PR shows both. That
-- applies every migration to a throwaway database and dumps its schema with
-- pg_dump 18. netlify/database/schema.test.ts fails while this file is out
-- of date.

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: english; Type: COLLATION; Schema: public; Owner: -
--

CREATE COLLATION public.english (provider = icu, locale = 'en-GB');

--
-- Name: pg_trgm; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA public;

--
-- Name: EXTENSION pg_trgm; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION pg_trgm IS 'text similarity measurement and index searching based on trigrams';

--
-- Name: unaccent; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA public;

--
-- Name: EXTENSION unaccent; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION unaccent IS 'text search dictionary that removes accents';

--
-- Name: phone; Type: DOMAIN; Schema: public; Owner: -
--

CREATE DOMAIN public.phone AS text
	CONSTRAINT phone_check CHECK ((VALUE ~ '^\+[1-9][0-9]{6,14}$'::text));

--
-- Name: campaign_letters_published_fixed(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.campaign_letters_published_fixed() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  RAISE EXCEPTION 'campaign letter % is published, so it can''t change', OLD.id;
END;
$$;

--
-- Name: civicrm_joined_at(date, timestamp with time zone); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.civicrm_joined_at(joined date, first_seen timestamp with time zone) RETURNS timestamp with time zone
    LANGUAGE sql IMMUTABLE
    AS $$
  SELECT coalesce(joined::timestamp AT TIME ZONE 'UTC', first_seen)
$$;

--
-- Name: contact_permission(text, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.contact_permission(for_topic text, for_way text, for_address text) RETURNS TABLE(send text, reason text, at timestamp with time zone, source text)
    LANGUAGE sql STABLE
    AS $$
SELECT r.send, r.reason, r.at, r.source FROM (
  (SELECT 1 AS tier, p.send, p.reason, p.at, p.source FROM contact_permissions p
   WHERE p.address = for_address AND p.way = for_way AND p.topic = for_topic)
  UNION ALL
  (SELECT 2, 'no', s.reason, s.at, s.source FROM consent_stops s
   WHERE s.address = for_address AND s.way = for_way ORDER BY s.rank, s.at LIMIT 1)
) r
ORDER BY r.tier
LIMIT 1
$$;

--
-- Name: email_hash(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.email_hash(email text) RETURNS text
    LANGUAGE sql IMMUTABLE
    AS $$ SELECT encode(sha256(convert_to(lower(btrim(email)), 'UTF8')), 'hex') $$;

--
-- Name: merge_supporters_by_phone(bigint[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.merge_supporters_by_phone(only_for bigint[] DEFAULT NULL::bigint[]) RETURNS SETOF bigint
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

--
-- Name: refresh_supporters_list(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.refresh_supporters_list() RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public', 'pg_temp'
    AS $$
BEGIN
  IF (SELECT relispopulated FROM pg_class WHERE oid = 'supporters_list_all'::regclass) THEN
    REFRESH MATERIALIZED VIEW CONCURRENTLY supporters_list_all;
  ELSE
    REFRESH MATERIALIZED VIEW supporters_list_all;
  END IF;
END
$$;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: city_places; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.city_places (
    geonames_id integer NOT NULL,
    name text NOT NULL,
    country text NOT NULL,
    latitude double precision NOT NULL,
    longitude double precision NOT NULL,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT city_places_country_check CHECK ((country ~ '^[A-Z]{2}$'::text))
);

ALTER TABLE ONLY public.city_places FORCE ROW LEVEL SECURITY;

--
-- Name: civicrm_contacts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.civicrm_contacts (
    contact_id bigint NOT NULL,
    airtable_id text,
    email text NOT NULL,
    on_hold boolean NOT NULL,
    on_hold_since timestamp with time zone NOT NULL,
    no_bulk_email boolean NOT NULL,
    no_bulk_email_since timestamp with time zone NOT NULL,
    do_not_email boolean NOT NULL,
    do_not_email_since timestamp with time zone NOT NULL,
    do_not_phone boolean NOT NULL,
    do_not_phone_since timestamp with time zone NOT NULL,
    do_not_sms boolean NOT NULL,
    do_not_sms_since timestamp with time zone NOT NULL,
    newsletter text NOT NULL,
    newsletter_since timestamp with time zone NOT NULL,
    volunteer_updates text NOT NULL,
    volunteer_updates_since timestamp with time zone NOT NULL,
    first_seen_at timestamp with time zone DEFAULT now() NOT NULL,
    gone_at timestamp with time zone,
    first_name text,
    last_name text,
    city text,
    postal_code text,
    joined_date date,
    intent text,
    phone text,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT civicrm_contacts_email_check CHECK ((email = lower(email))),
    CONSTRAINT civicrm_contacts_intent_check CHECK ((intent = ANY (ARRAY['act_now'::text, 'volunteer'::text, 'lead'::text, 'none'::text, 'keep_informed'::text]))),
    CONSTRAINT civicrm_contacts_newsletter_check CHECK ((newsletter = ANY (ARRAY['subscribed'::text, 'unsubscribed'::text, 'not_opted_in'::text, 'not_on_list'::text]))),
    CONSTRAINT civicrm_contacts_phone_check CHECK ((NOT (((phone)::public.phone)::text IS DISTINCT FROM phone))),
    CONSTRAINT civicrm_contacts_volunteer_updates_check CHECK ((volunteer_updates = ANY (ARRAY['subscribed'::text, 'unsubscribed'::text, 'not_opted_in'::text, 'not_on_list'::text])))
);

ALTER TABLE ONLY public.civicrm_contacts FORCE ROW LEVEL SECURITY;

--
-- Name: form_entries; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.form_entries (
    id bigint NOT NULL,
    form text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    name text NOT NULL,
    email text,
    phone text,
    city text,
    postcode text,
    contact_consent boolean NOT NULL,
    utm_source text,
    bulk_notice_at timestamp with time zone,
    address_first_line text,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    email_lower text GENERATED ALWAYS AS (lower(TRIM(BOTH FROM email))) STORED,
    geonames_id integer,
    CONSTRAINT form_entries_email_check CHECK (((email IS NOT NULL) OR (phone IS NOT NULL))),
    CONSTRAINT form_entries_phone_check CHECK ((NOT (((phone)::public.phone)::text IS DISTINCT FROM phone)))
);

ALTER TABLE ONLY public.form_entries FORCE ROW LEVEL SECURITY;

--
-- Name: form_entry_luma; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.form_entry_luma (
    entry_id bigint NOT NULL,
    event_id text NOT NULL,
    status text NOT NULL,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT form_entry_luma_status_check CHECK ((status = ANY (ARRAY['added'::text, 'skipped'::text, 'not-configured'::text, 'failed'::text])))
);

ALTER TABLE ONLY public.form_entry_luma FORCE ROW LEVEL SECURITY;

--
-- Name: letters; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.letters (
    id bigint NOT NULL,
    notable_person_id bigint CONSTRAINT letters_politician_id_not_null NOT NULL,
    status text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    sent_at timestamp with time zone,
    replied_at timestamp with time zone,
    kind text NOT NULL,
    taken_at timestamp with time zone,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT letters_kind_check CHECK ((kind = ANY (ARRAY['supporter'::text, 'pauseai'::text]))),
    CONSTRAINT letters_status_check CHECK (((status = ANY (ARRAY['sending'::text, 'sent'::text, 'not_sent'::text, 'bounced'::text, 'spam_complaint'::text, 'uncertain'::text])) OR ((kind = 'pauseai'::text) AND (status = ANY (ARRAY['scheduled'::text, 'cancelled'::text, 'skipped'::text]))) OR ((kind = 'supporter'::text) AND (status = 'queued'::text))))
);

ALTER TABLE ONLY public.letters FORCE ROW LEVEL SECURITY;

--
-- Name: letters_from_supporters; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.letters_from_supporters (
    id bigint NOT NULL,
    kind text DEFAULT 'supporter'::text NOT NULL,
    campaign text NOT NULL,
    subject text NOT NULL,
    postmark_mailbox text,
    airtable_id text,
    entry_id bigint NOT NULL,
    proxy_id bigint,
    letter jsonb,
    draft text,
    draft_approximate boolean,
    own_words real,
    copy_state text,
    copy_taken_at timestamp with time zone,
    campaign_letter_id bigint,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT letters_from_supporters_copy_state_check CHECK ((copy_state = ANY (ARRAY['queued'::text, 'sending'::text, 'sent'::text, 'held'::text, 'uncertain'::text]))),
    CONSTRAINT letters_from_supporters_draft CHECK ((((draft IS NULL) = (draft_approximate IS NULL)) AND ((draft IS NULL) = (own_words IS NULL)))),
    CONSTRAINT letters_from_supporters_kind_check CHECK ((kind = 'supporter'::text)),
    CONSTRAINT letters_from_supporters_letter CHECK ((((proxy_id IS NULL) OR (letter IS NOT NULL)) AND ((proxy_id IS NULL) = (copy_state IS NULL)))),
    CONSTRAINT letters_from_supporters_own_words_check CHECK (((own_words >= (0)::double precision) AND (own_words <= (1)::double precision))),
    CONSTRAINT letters_from_supporters_sent_by CHECK ((num_nonnulls(postmark_mailbox, airtable_id, proxy_id) = 1))
);

ALTER TABLE ONLY public.letters_from_supporters FORCE ROW LEVEL SECURITY;

--
-- Name: luma_event_hosts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.luma_event_hosts (
    event_id text NOT NULL,
    user_id text NOT NULL,
    added_at timestamp with time zone,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL
);

ALTER TABLE ONLY public.luma_event_hosts FORCE ROW LEVEL SECURITY;

--
-- Name: luma_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.luma_events (
    id text NOT NULL,
    name text NOT NULL,
    url text NOT NULL,
    start_at timestamp with time zone NOT NULL,
    access text NOT NULL,
    latitude double precision,
    longitude double precision,
    first_seen_at timestamp with time zone DEFAULT now() NOT NULL,
    changed_at timestamp with time zone DEFAULT now() NOT NULL,
    guests_synced_at timestamp with time zone,
    guests_error text,
    removed_at timestamp with time zone,
    tags text[] DEFAULT '{}'::text[] NOT NULL,
    created_at timestamp with time zone,
    hosts_synced_at timestamp with time zone,
    hosts_error text,
    location_type text,
    tags_checked_at timestamp with time zone,
    guests_failure jsonb,
    hosts_failure jsonb,
    visibility text DEFAULT 'public'::text NOT NULL,
    require_approval boolean DEFAULT false NOT NULL,
    location jsonb,
    location_visibility text DEFAULT 'public'::text NOT NULL,
    city text GENERATED ALWAYS AS ((location ->> 'city'::text)) STORED,
    region text GENERATED ALWAYS AS ((location ->> 'region'::text)) STORED,
    questions text[],
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    time_zone text,
    CONSTRAINT luma_events_access_check CHECK ((access = ANY (ARRAY['manage'::text, 'view'::text]))),
    CONSTRAINT luma_events_check CHECK (((latitude IS NULL) = (longitude IS NULL))),
    CONSTRAINT luma_events_location_check CHECK ((jsonb_typeof(location) = 'object'::text)),
    CONSTRAINT luma_events_location_visibility_check CHECK ((location_visibility = ANY (ARRAY['public'::text, 'guests-only'::text]))),
    CONSTRAINT luma_events_time_zone_check CHECK ((time_zone <> ''::text)),
    CONSTRAINT luma_events_visibility_check CHECK ((visibility = ANY (ARRAY['public'::text, 'members-only'::text, 'private'::text])))
);

ALTER TABLE ONLY public.luma_events FORCE ROW LEVEL SECURITY;

--
-- Name: luma_guests; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.luma_guests (
    id text NOT NULL,
    event_id text NOT NULL,
    user_id text NOT NULL,
    approval_status text NOT NULL,
    registered_at timestamp with time zone NOT NULL,
    phone text,
    postcode text,
    utm_source text,
    removed_at timestamp with time zone,
    changed_at timestamp with time zone DEFAULT now() NOT NULL,
    address_first_line text,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT luma_guests_approval_status_check CHECK ((approval_status = ANY (ARRAY['approved'::text, 'pending_approval'::text, 'waitlist'::text, 'declined'::text]))),
    CONSTRAINT luma_guests_phone_check CHECK ((NOT (((phone)::public.phone)::text IS DISTINCT FROM phone)))
);

ALTER TABLE ONLY public.luma_guests FORCE ROW LEVEL SECURITY;

--
-- Name: luma_people; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.luma_people (
    user_id text NOT NULL,
    email text NOT NULL,
    name text DEFAULT ''::text NOT NULL,
    contact_since timestamp with time zone,
    changed_at timestamp with time zone DEFAULT now() NOT NULL,
    contact_seen_at timestamp with time zone,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT luma_people_email_check CHECK ((email = lower(email)))
);

ALTER TABLE ONLY public.luma_people FORCE ROW LEVEL SECURITY;

--
-- Name: named_places; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.named_places (
    name text NOT NULL,
    latitude double precision,
    longitude double precision,
    place text,
    region text,
    looked_up_at timestamp with time zone DEFAULT now() NOT NULL,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT named_places_check CHECK (((latitude IS NULL) = (longitude IS NULL))),
    CONSTRAINT named_places_name_check CHECK ((name = lower(TRIM(BOTH FROM name))))
);

ALTER TABLE ONLY public.named_places FORCE ROW LEVEL SECURITY;

--
-- Name: notable_people; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notable_people (
    id bigint NOT NULL,
    kind text NOT NULL,
    name text NOT NULL,
    salutation text DEFAULT ''::text NOT NULL,
    email text,
    status text DEFAULT 'in_office'::text NOT NULL,
    important_target boolean DEFAULT false NOT NULL,
    personal_connection boolean DEFAULT false NOT NULL,
    airtable_id text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    salutation_to_check boolean DEFAULT false NOT NULL,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    email_lower text GENERATED ALWAYS AS (lower(email)) STORED,
    CONSTRAINT notable_people_kind_check CHECK ((kind = 'politician'::text)),
    CONSTRAINT notable_people_not_shared_inbox CHECK ((lower(email) <> 'contactholmember@parliament.uk'::text)),
    CONSTRAINT notable_people_status_check CHECK ((status = ANY (ARRAY['in_office'::text, 'died'::text, 'retired'::text, 'left_office'::text])))
);

ALTER TABLE ONLY public.notable_people FORCE ROW LEVEL SECURITY;

--
-- Name: opt_outs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.opt_outs (
    id bigint NOT NULL,
    address text NOT NULL,
    list text NOT NULL,
    source text NOT NULL,
    source_ref text NOT NULL,
    unsubscribed_at timestamp with time zone NOT NULL,
    resubscribed_at timestamp with time zone,
    way text DEFAULT 'email'::text CONSTRAINT opt_outs_channel_not_null NOT NULL,
    recorded_by text,
    how text,
    message_id bigint,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT opt_outs_address_check CHECK ((address = lower(address))),
    CONSTRAINT opt_outs_bulk_email CHECK (((list <> 'bulk'::text) OR (way = 'email'::text))),
    CONSTRAINT opt_outs_how CHECK (((source = 'staff'::text) = ((how IS NOT NULL) AND (how <> ''::text)))),
    CONSTRAINT opt_outs_list_check CHECK ((list = ANY (ARRAY['newsletter'::text, 'events'::text, 'volunteering'::text, 'bulk'::text, 'all'::text]))),
    CONSTRAINT opt_outs_number_check CHECK (((way = 'email'::text) OR (NOT (((address)::public.phone)::text IS DISTINCT FROM address)))),
    CONSTRAINT opt_outs_recorded_by CHECK (((source = ANY (ARRAY['staff'::text, 'reply'::text])) = (recorded_by IS NOT NULL))),
    CONSTRAINT opt_outs_recorded_by_check CHECK ((recorded_by = lower(recorded_by))),
    CONSTRAINT opt_outs_source_check CHECK ((source = ANY (ARRAY['luma-webhook'::text, 'luma-contacts'::text, 'civicrm'::text, 'link'::text, 'list-unsubscribe'::text, 'postmark-complaint'::text, 'reply'::text, 'staff'::text, 'preferences'::text, 'civicrm-check'::text, 'whatsapp'::text]))),
    CONSTRAINT opt_outs_way_check CHECK ((way = ANY (ARRAY['email'::text, 'text'::text, 'call'::text])))
);

ALTER TABLE ONLY public.opt_outs FORCE ROW LEVEL SECURITY;

--
-- Name: postcode_places; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.postcode_places (
    postcode text NOT NULL,
    latitude double precision,
    longitude double precision,
    place text,
    region text,
    looked_up_at timestamp with time zone DEFAULT now() NOT NULL,
    constituency text,
    constituency_checked boolean DEFAULT false NOT NULL,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT postcode_places_check CHECK (((latitude IS NULL) = (longitude IS NULL))),
    CONSTRAINT postcode_places_postcode_check CHECK ((postcode = upper(replace(postcode, ' '::text, ''::text))))
);

ALTER TABLE ONLY public.postcode_places FORCE ROW LEVEL SECURITY;

--
-- Name: signup_upload_entries; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.signup_upload_entries (
    entry_id bigint NOT NULL,
    upload_id bigint NOT NULL,
    new_entry boolean NOT NULL,
    known text,
    luma text,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT signup_upload_entries_known_check CHECK ((known = ANY (ARRAY['email'::text, 'mobile'::text]))),
    CONSTRAINT signup_upload_entries_luma_check CHECK ((luma = ANY (ARRAY['going'::text, 'added'::text, 'skipped'::text, 'failed'::text, 'not-configured'::text])))
);

ALTER TABLE ONLY public.signup_upload_entries FORCE ROW LEVEL SECURITY;

--
-- Name: signup_uploads; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.signup_uploads (
    id bigint NOT NULL,
    filename text NOT NULL,
    signed_on date NOT NULL,
    note text,
    event_id text,
    imported integer NOT NULL,
    held_back integer NOT NULL,
    uploaded_by text NOT NULL,
    uploaded_at timestamp with time zone NOT NULL,
    kind text DEFAULT 'paper'::text NOT NULL,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT signup_uploads_held_back_check CHECK ((held_back >= 0)),
    CONSTRAINT signup_uploads_imported_check CHECK ((imported >= 0)),
    CONSTRAINT signup_uploads_kind_check CHECK ((kind = ANY (ARRAY['paper'::text, 'whatsapp'::text, 'bulk'::text]))),
    CONSTRAINT signup_uploads_note_check CHECK ((btrim(note) <> ''::text))
);

ALTER TABLE ONLY public.signup_uploads FORCE ROW LEVEL SECURITY;

--
-- Name: supporter_activity_civicrm; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.supporter_activity_civicrm WITH (security_invoker='true') AS
 SELECT c.contact_id AS source_id,
    public.civicrm_joined_at(c.joined_date, c.first_seen_at) AS at,
    'member-joined'::text AS kind,
    c.intent AS title,
    NULL::text AS detail,
    NULL::text AS href,
    NULL::text AS status,
    c.org_id
   FROM public.civicrm_contacts c
  WHERE (c.gone_at IS NULL)
UNION ALL
 SELECT c.contact_id AS source_id,
    c.gone_at AS at,
    'member-left'::text AS kind,
    NULL::text AS title,
    NULL::text AS detail,
    NULL::text AS href,
    NULL::text AS status,
    c.org_id
   FROM public.civicrm_contacts c
  WHERE (c.gone_at IS NOT NULL);

--
-- Name: supporter_activity_form; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.supporter_activity_form WITH (security_invoker='true') AS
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

--
-- Name: supporter_links; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.supporter_links (
    id bigint NOT NULL,
    supporter_id bigint NOT NULL,
    luma_user_id text,
    matched_by text NOT NULL,
    matched_value text NOT NULL,
    linked_at timestamp with time zone DEFAULT now() NOT NULL,
    form_entry_id bigint,
    civicrm_contact_id bigint,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT supporter_links_check CHECK ((num_nonnulls(luma_user_id, form_entry_id, civicrm_contact_id) = 1)),
    CONSTRAINT supporter_links_matched_by_check CHECK ((matched_by = ANY (ARRAY['email'::text, 'phone'::text]))),
    CONSTRAINT supporter_links_matched_value_check CHECK ((matched_value = lower(matched_value))),
    CONSTRAINT supporter_links_number_check CHECK (((matched_by <> 'phone'::text) OR (NOT (((matched_value)::public.phone)::text IS DISTINCT FROM matched_value))))
);

ALTER TABLE ONLY public.supporter_links FORCE ROW LEVEL SECURITY;

--
-- Name: supporter_activity; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.supporter_activity WITH (security_invoker='true') AS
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
   FROM (public.luma_people p
     JOIN public.supporter_links k ON (((k.luma_user_id = p.user_id) AND (k.org_id = p.org_id))))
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
    NULL::jsonb AS luma,
    k.org_id
   FROM ((public.luma_guests g
     JOIN public.luma_events e ON (((e.id = g.event_id) AND (e.org_id = g.org_id))))
     JOIN public.supporter_links k ON (((k.luma_user_id = g.user_id) AND (k.org_id = g.org_id))))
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
    a.luma,
    k.org_id
   FROM ((public.supporter_activity_form a
     JOIN public.supporter_links k ON ((k.form_entry_id = a.source_id)))
     JOIN public.form_entries f ON ((f.id = a.source_id)))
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
   FROM (public.opt_outs o
     JOIN ( SELECT DISTINCT supporter_links.supporter_id,
            supporter_links.matched_value,
            supporter_links.org_id
           FROM public.supporter_links) k ON (((k.matched_value = o.address) AND (k.org_id = o.org_id))))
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
   FROM (public.opt_outs o
     JOIN ( SELECT DISTINCT supporter_links.supporter_id,
            supporter_links.matched_value,
            supporter_links.org_id
           FROM public.supporter_links) k ON (((k.matched_value = o.address) AND (k.org_id = o.org_id))))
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
    NULL::jsonb AS luma,
    k.org_id
   FROM ((public.luma_event_hosts h
     JOIN public.luma_events e ON (((e.id = h.event_id) AND (e.org_id = h.org_id))))
     JOIN public.supporter_links k ON (((k.luma_user_id = h.user_id) AND (k.org_id = h.org_id))))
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
   FROM (public.supporter_activity_civicrm a
     JOIN public.supporter_links k ON (((k.civicrm_contact_id = a.source_id) AND (k.org_id = a.org_id))))
  WHERE ((a.kind <> 'member-left'::text) OR (NOT (EXISTS ( SELECT 1
           FROM (public.supporter_links o
             JOIN public.civicrm_contacts c ON (((c.contact_id = o.civicrm_contact_id) AND (c.org_id = o.org_id))))
          WHERE ((o.supporter_id = k.supporter_id) AND (c.gone_at IS NULL))))));

--
-- Name: supporter_contact_civicrm; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.supporter_contact_civicrm WITH (security_invoker='true') AS
 SELECT contact_id AS source_id,
    public.civicrm_joined_at(joined_date, first_seen_at) AS at,
    phone,
    postal_code AS postcode,
    NULL::double precision AS latitude,
    NULL::double precision AS longitude,
    city,
    NULL::text AS address_first_line,
    org_id
   FROM public.civicrm_contacts c
  WHERE (gone_at IS NULL);

--
-- Name: supporter_contact_form; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.supporter_contact_form WITH (security_invoker='true') AS
 SELECT id AS source_id,
    created_at AS at,
    phone,
    postcode,
    NULL::double precision AS latitude,
    NULL::double precision AS longitude,
    city,
    address_first_line,
    org_id
   FROM public.form_entries f;

--
-- Name: supporter_contact_luma; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.supporter_contact_luma WITH (security_invoker='true') AS
 SELECT g.user_id AS source_id,
    g.registered_at AS at,
    g.phone,
    g.postcode,
    e.latitude,
    e.longitude,
    (e.location ->> 'city'::text) AS city,
    g.address_first_line,
    g.org_id
   FROM (public.luma_guests g
     JOIN public.luma_events e ON (((e.id = g.event_id) AND (e.org_id = g.org_id))));

--
-- Name: supporter_contact; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.supporter_contact WITH (security_invoker='true') AS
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
   FROM (public.supporter_contact_luma c
     JOIN public.supporter_links k ON (((k.luma_user_id = c.source_id) AND (k.org_id = c.org_id))))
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
   FROM ((public.supporter_contact_form c
     JOIN public.supporter_links k ON ((k.form_entry_id = c.source_id)))
     JOIN public.form_entries f ON ((f.id = c.source_id)))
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
   FROM (public.supporter_contact_civicrm c
     JOIN public.supporter_links k ON (((k.civicrm_contact_id = c.source_id) AND (k.org_id = c.org_id))));

--
-- Name: supporter_source_civicrm; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.supporter_source_civicrm WITH (security_invoker='true') AS
 SELECT contact_id AS source_id,
    email,
        CASE
            WHEN (gone_at IS NULL) THEN concat_ws(' '::text, NULLIF(btrim(first_name), ''::text), NULLIF(btrim(last_name), ''::text))
            ELSE ''::text
        END AS name,
    public.civicrm_joined_at(joined_date, first_seen_at) AS seen_at,
    org_id
   FROM public.civicrm_contacts c;

--
-- Name: supporter_source_form; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.supporter_source_form WITH (security_invoker='true') AS
 SELECT id AS source_id,
    email_lower AS email,
    name,
    created_at AS seen_at,
    org_id
   FROM public.form_entries f;

--
-- Name: supporter_source_luma; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.supporter_source_luma WITH (security_invoker='true') AS
 SELECT user_id AS source_id,
    email,
    name,
    LEAST(contact_since, ( SELECT min(g.registered_at) AS min
           FROM public.luma_guests g
          WHERE ((g.user_id = p.user_id) AND (g.org_id = p.org_id)))) AS seen_at,
    org_id
   FROM public.luma_people p;

--
-- Name: supporter_identity; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.supporter_identity WITH (security_invoker='true') AS
 SELECT k.supporter_id,
    'luma'::text AS source,
    s.email,
    s.name,
    s.seen_at,
    k.org_id
   FROM (public.supporter_source_luma s
     JOIN public.supporter_links k ON (((k.luma_user_id = s.source_id) AND (k.org_id = s.org_id))))
UNION ALL
 SELECT k.supporter_id,
    f.form AS source,
    s.email,
    s.name,
    s.seen_at,
    k.org_id
   FROM ((public.supporter_source_form s
     JOIN public.supporter_links k ON ((k.form_entry_id = s.source_id)))
     JOIN public.form_entries f ON ((f.id = s.source_id)))
UNION ALL
 SELECT k.supporter_id,
    'civicrm'::text AS source,
    s.email,
    s.name,
    s.seen_at,
    k.org_id
   FROM (public.supporter_source_civicrm s
     JOIN public.supporter_links k ON (((k.civicrm_contact_id = s.source_id) AND (k.org_id = s.org_id))));

--
-- Name: supporter_place; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.supporter_place WITH (security_invoker='true') AS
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
           FROM (public.supporter_contact c
             JOIN public.postcode_places p ON (((p.postcode = upper(replace(c.postcode, ' '::text, ''::text))) AND (p.org_id = c.org_id))))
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
           FROM (public.supporter_contact c
             JOIN public.named_places n ON (((n.name = lower(TRIM(BOTH FROM c.city))) AND (n.org_id = c.org_id))))
          WHERE ((c.source <> 'luma'::text) AND (n.latitude IS NOT NULL))
        UNION ALL
         SELECT k.supporter_id,
            2,
            f.created_at,
            p.latitude,
            p.longitude,
            p.name,
            NULL::text AS text,
            'city'::text AS text,
            f.city
           FROM ((public.form_entries f
             JOIN public.supporter_links k ON (((k.form_entry_id = f.id) AND (k.org_id = f.org_id))))
             JOIN public.city_places p ON (((p.geonames_id = f.geonames_id) AND (p.org_id = f.org_id))))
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
           FROM (((public.luma_guests g
             JOIN public.supporter_links k ON (((k.luma_user_id = g.user_id) AND (k.org_id = g.org_id))))
             JOIN public.luma_events e ON (((e.id = g.event_id) AND (e.org_id = g.org_id))))
             LEFT JOIN public.named_places n ON (((n.name = lower(TRIM(BOTH FROM (e.location ->> 'city'::text)))) AND (n.org_id = e.org_id))))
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

--
-- Name: supporters; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.supporters (
    id bigint NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    first_seen_at timestamp with time zone,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL
);

ALTER TABLE ONLY public.supporters FORCE ROW LEVEL SECURITY;

--
-- Name: supporters_summary; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.supporters_summary WITH (security_invoker='true') AS
 WITH ident AS (
         SELECT supporter_identity.supporter_id,
            (array_agg(supporter_identity.name ORDER BY (supporter_identity.source = ANY (ARRAY['whatsapp-community'::text, 'whatsapp-join'::text])), supporter_identity.seen_at DESC NULLS LAST, supporter_identity.name) FILTER (WHERE (supporter_identity.name <> ''::text)))[1] AS name,
            array_agg(DISTINCT supporter_identity.email ORDER BY supporter_identity.email) FILTER (WHERE (supporter_identity.email IS NOT NULL)) AS emails,
            array_agg(DISTINCT supporter_identity.source ORDER BY supporter_identity.source) AS sources
           FROM public.supporter_identity
          GROUP BY supporter_identity.supporter_id
        ), act AS (
         SELECT supporter_activity.supporter_id,
            bool_or((supporter_activity.kind = 'luma-contact'::text)) AS luma_contact,
            max(supporter_activity.at) AS last_active_at,
            (count(DISTINCT supporter_activity.href) FILTER (WHERE (((supporter_activity.kind = 'luma-registered'::text) AND (supporter_activity.detail <> 'declined'::text)) OR (supporter_activity.kind = 'luma-hosted'::text))))::integer AS events,
            (count(*) FILTER (WHERE (supporter_activity.kind = 'letter'::text)))::integer AS letters
           FROM public.supporter_activity
          GROUP BY supporter_activity.supporter_id
        ), contact AS (
         SELECT supporter_contact.supporter_id,
            (array_agg(supporter_contact.phone ORDER BY supporter_contact.at DESC, supporter_contact.phone) FILTER (WHERE (supporter_contact.phone IS NOT NULL)))[1] AS phone,
            (array_agg(supporter_contact.postcode ORDER BY supporter_contact.at DESC, supporter_contact.postcode) FILTER (WHERE (supporter_contact.postcode IS NOT NULL)))[1] AS postcode
           FROM public.supporter_contact
          GROUP BY supporter_contact.supporter_id
        ), mem AS (
         SELECT DISTINCT k.supporter_id
           FROM (public.supporter_links k
             JOIN public.civicrm_contacts c ON (((c.contact_id = k.civicrm_contact_id) AND (c.org_id = k.org_id))))
          WHERE (c.gone_at IS NULL)
        ), ph AS (
         SELECT n.supporter_id,
            array_agg(n.number ORDER BY n.at DESC, n.number) AS phones
           FROM ( SELECT c.supporter_id,
                    c.phone AS number,
                    max(c.at) AS at
                   FROM public.supporter_contact c
                  WHERE (c.phone IS NOT NULL)
                  GROUP BY c.supporter_id, c.phone) n
          GROUP BY n.supporter_id
        )
 SELECT s.id,
    ident.name,
    ident.emails,
    contact.phone,
    contact.postcode,
    ident.sources,
    (COALESCE(act.luma_contact, false) AND (NOT (EXISTS ( SELECT 1
           FROM public.opt_outs o
          WHERE ((o.list = 'events'::text) AND (o.way = 'email'::text) AND (o.resubscribed_at IS NULL) AND (o.address = ANY (ident.emails)) AND (o.org_id = s.org_id)))))) AS luma_contact,
    s.first_seen_at,
    act.last_active_at,
    COALESCE(act.events, 0) AS events,
    COALESCE(act.letters, 0) AS letters,
    (mem.supporter_id IS NOT NULL) AS member,
    COALESCE(act.luma_contact, false) AS luma_follows,
    COALESCE(ph.phones, '{}'::text[]) AS phones,
    s.org_id
   FROM (((((public.supporters s
     LEFT JOIN ident ON ((ident.supporter_id = s.id)))
     LEFT JOIN act ON ((act.supporter_id = s.id)))
     LEFT JOIN contact ON ((contact.supporter_id = s.id)))
     LEFT JOIN mem ON ((mem.supporter_id = s.id)))
     LEFT JOIN ph ON ((ph.supporter_id = s.id)));

--
-- Name: supporters_list_all; Type: MATERIALIZED VIEW; Schema: public; Owner: -
--

CREATE MATERIALIZED VIEW public.supporters_list_all AS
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
    sp.region,
    sp.latitude,
    sp.longitude,
    s.phones,
    s.org_id
   FROM ((public.supporters_summary s
     LEFT JOIN public.supporter_place sp ON ((sp.supporter_id = s.id)))
     LEFT JOIN ( SELECT DISTINCT ON (i.supporter_id) i.supporter_id,
            i.email
           FROM public.supporter_identity i
          WHERE (i.email IS NOT NULL)
          ORDER BY i.supporter_id, i.seen_at DESC NULLS LAST, i.email) newest ON ((newest.supporter_id = s.id)))
  WITH NO DATA;

--
-- Name: supporters_list; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.supporters_list AS
 SELECT id,
    name,
    emails,
    email,
    phone,
    postcode,
    sources,
    luma_follows,
    first_seen_at,
    last_active_at,
    events,
    letters,
    member,
    place,
    basis,
    given,
    region,
    latitude,
    longitude,
    phones
   FROM public.supporters_list_all
  WHERE (org_id = (current_setting('app.org'::text))::smallint);

--
-- Name: supporters_added(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.supporters_added() RETURNS SETOF public.supporters_list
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

--
-- Name: whatsapp_number_hash(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.whatsapp_number_hash(number text) RETURNS text
    LANGUAGE sql IMMUTABLE
    AS $$ SELECT encode(sha256(convert_to(number::phone, 'UTF8')), 'hex') $$;

--
-- Name: ask_kind_statuses; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ask_kind_statuses (
    kind text NOT NULL,
    status text NOT NULL,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT ask_kind_statuses_kind_check CHECK ((kind = ANY (ARRAY['letter'::text, 'event'::text])))
);

ALTER TABLE ONLY public.ask_kind_statuses FORCE ROW LEVEL SECURITY;

--
-- Name: ask_statuses; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ask_statuses (
    notable_person_id bigint NOT NULL,
    ask text NOT NULL,
    ask_kind text NOT NULL,
    status text NOT NULL,
    status_date date,
    note text DEFAULT ''::text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_by text NOT NULL,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL
);

ALTER TABLE ONLY public.ask_statuses FORCE ROW LEVEL SECURITY;

--
-- Name: asks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.asks (
    slug text NOT NULL,
    title text NOT NULL,
    kind text NOT NULL,
    date date NOT NULL,
    url text,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT asks_kind_check CHECK ((kind = ANY (ARRAY['letter'::text, 'event'::text]))),
    CONSTRAINT asks_slug_check CHECK ((slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text)),
    CONSTRAINT asks_url_check CHECK ((url ~ '^(https://|/)'::text))
);

ALTER TABLE ONLY public.asks FORCE ROW LEVEL SECURITY;

--
-- Name: audit_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.audit_log (
    id bigint NOT NULL,
    at timestamp with time zone DEFAULT now() NOT NULL,
    actor text NOT NULL,
    action text NOT NULL,
    details jsonb DEFAULT '{}'::jsonb NOT NULL,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    politician_id bigint GENERATED ALWAYS AS (
CASE
    WHEN (
    CASE
        WHEN (action = ANY (ARRAY['add politician'::text, 'edit politician'::text, 'remove politician'::text, 'delete politician'::text])) THEN (details ->> 'id'::text)
        ELSE (details ->> 'politicianId'::text)
    END ~ '^[0-9]{1,18}$'::text) THEN (
    CASE
        WHEN (action = ANY (ARRAY['add politician'::text, 'edit politician'::text, 'remove politician'::text, 'delete politician'::text])) THEN (details ->> 'id'::text)
        ELSE (details ->> 'politicianId'::text)
    END)::bigint
    ELSE NULL::bigint
END) STORED,
    email_address text GENERATED ALWAYS AS (
CASE
    WHEN (action = ANY (ARRAY['block address'::text, 'unblock address'::text])) THEN (details ->> 'address'::text)
    ELSE NULL::text
END) STORED
);

ALTER TABLE ONLY public.audit_log FORCE ROW LEVEL SECURITY;

--
-- Name: COLUMN audit_log.politician_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audit_log.politician_id IS 'A stopgap: the politician the entry is about, while their history is kept in the audit log (investments/politician-history.md).';

--
-- Name: COLUMN audit_log.email_address; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audit_log.email_address IS 'A stopgap: the address, an email address or a phone number, the entry blocks or unblocks, while a politician''s history is kept in the audit log (investments/politician-history.md).';

--
-- Name: audit_log_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.audit_log ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.audit_log_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: broadcast_answers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.broadcast_answers (
    id bigint NOT NULL,
    reply_id bigint NOT NULL,
    draft_id uuid NOT NULL,
    sent_by text NOT NULL,
    body jsonb,
    status text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    sent_at timestamp with time zone,
    gmail_message_id text,
    rfc_message_id text,
    from_gmail boolean DEFAULT false NOT NULL,
    emoji text,
    removed_at timestamp with time zone,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT broadcast_answers_check CHECK (((status = 'sent'::text) = (sent_at IS NOT NULL))),
    CONSTRAINT broadcast_answers_removed_reaction CHECK (((removed_at IS NULL) OR (emoji IS NOT NULL))),
    CONSTRAINT broadcast_answers_sent_by_check CHECK ((sent_by = lower(sent_by))),
    CONSTRAINT broadcast_answers_status_check CHECK ((status = ANY (ARRAY['sending'::text, 'sent'::text]))),
    CONSTRAINT broadcast_answers_words_or_emoji CHECK (((emoji IS NULL) = (body IS NOT NULL)))
);

ALTER TABLE ONLY public.broadcast_answers FORCE ROW LEVEL SECURITY;

--
-- Name: broadcast_answers_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.broadcast_answers ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.broadcast_answers_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: broadcast_headers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.broadcast_headers (
    mailing_id bigint NOT NULL,
    variant text NOT NULL,
    place jsonb,
    picture_id uuid,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT broadcast_headers_variant_check CHECK ((variant = ANY (ARRAY['default'::text, 'conditional'::text])))
);

ALTER TABLE ONLY public.broadcast_headers FORCE ROW LEVEL SECURITY;

--
-- Name: broadcast_message_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.broadcast_message_events (
    id bigint NOT NULL,
    message_id bigint NOT NULL,
    at timestamp with time zone DEFAULT now() NOT NULL,
    kind text NOT NULL,
    details jsonb DEFAULT '{}'::jsonb NOT NULL,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT broadcast_message_events_kind_check CHECK ((kind = ANY (ARRAY['replied'::text, 'opted-out'::text])))
);

ALTER TABLE ONLY public.broadcast_message_events FORCE ROW LEVEL SECURITY;

--
-- Name: broadcast_message_events_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.broadcast_message_events ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.broadcast_message_events_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: broadcast_messages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.broadcast_messages (
    id bigint NOT NULL,
    mailing_id bigint NOT NULL,
    supporter_id bigint,
    address text,
    status text NOT NULL,
    merge_values jsonb,
    skip_reason text,
    sent_at timestamp with time zone,
    link_token_hash text,
    rfc_message_id text,
    topics text[] DEFAULT '{}'::text[] NOT NULL,
    sending_since timestamp with time zone,
    not_before timestamp with time zone,
    handed_at timestamp with time zone,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT broadcast_messages_check CHECK (((status = 'skipped'::text) = (skip_reason IS NOT NULL))),
    CONSTRAINT broadcast_messages_check1 CHECK (((supporter_id IS NOT NULL) OR ((address IS NULL) AND (merge_values IS NULL)))),
    CONSTRAINT broadcast_messages_check2 CHECK (((status = 'sending'::text) = (sending_since IS NOT NULL))),
    CONSTRAINT broadcast_messages_skip_reason_check CHECK ((skip_reason = ANY (ARRAY['blocked'::text, 'unsubscribed'::text, 'no-permission'::text, 'unreachable'::text, 'suppressed'::text, 'bad-number'::text, 'not-going'::text]))),
    CONSTRAINT broadcast_messages_status_check CHECK ((status = ANY (ARRAY['scheduled'::text, 'sending'::text, 'sent'::text, 'delivered'::text, 'failed'::text, 'skipped'::text, 'cancelled'::text])))
);

ALTER TABLE ONLY public.broadcast_messages FORCE ROW LEVEL SECURITY;

--
-- Name: broadcast_messages_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.broadcast_messages ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.broadcast_messages_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: broadcast_replies; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.broadcast_replies (
    id bigint NOT NULL,
    message_id bigint NOT NULL,
    received_at timestamp with time zone NOT NULL,
    from_address text NOT NULL,
    subject text NOT NULL,
    account text,
    gmail_message_id text,
    gmail_thread_id text,
    rfc_message_id text,
    blob_key text,
    automatic boolean NOT NULL,
    outcome text,
    dealt_by text,
    dealt_at timestamp with time zone,
    provider_message_id text,
    body text,
    kind text,
    reaction_to text,
    removed_at timestamp with time zone,
    alerted_at timestamp with time zone,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT broadcast_replies_check CHECK (((outcome IS NULL) = (dealt_by IS NULL))),
    CONSTRAINT broadcast_replies_check1 CHECK (((outcome IS NULL) = (dealt_at IS NULL))),
    CONSTRAINT broadcast_replies_check2 CHECK ((NOT (automatic AND (outcome IS NOT NULL)))),
    CONSTRAINT broadcast_replies_dealt_by_check CHECK ((dealt_by = lower(dealt_by))),
    CONSTRAINT broadcast_replies_from_address_check CHECK ((from_address = lower(from_address))),
    CONSTRAINT broadcast_replies_gmail CHECK ((num_nonnulls(account, gmail_message_id, gmail_thread_id, blob_key) = ANY (ARRAY[0, 4]))),
    CONSTRAINT broadcast_replies_number_check CHECK (((provider_message_id IS NULL) OR (NOT (((from_address)::public.phone)::text IS DISTINCT FROM from_address)))),
    CONSTRAINT broadcast_replies_one_kind CHECK ((num_nonnulls(gmail_message_id, provider_message_id) = 1)),
    CONSTRAINT broadcast_replies_outcome_check CHECK ((outcome = ANY (ARRAY['opted-out'::text, 'nothing'::text, 'answered'::text]))),
    CONSTRAINT broadcast_replies_reaction CHECK (((NOT (kind IS DISTINCT FROM 'reaction'::text)) OR (num_nonnulls(reaction_to, removed_at) = 0))),
    CONSTRAINT broadcast_replies_whatsapp CHECK (((provider_message_id IS NULL) = (num_nonnulls(body, kind) = 0)))
);

ALTER TABLE ONLY public.broadcast_replies FORCE ROW LEVEL SECURITY;

--
-- Name: broadcast_replies_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.broadcast_replies ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.broadcast_replies_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: campaign_letters; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.campaign_letters (
    id bigint NOT NULL,
    campaign text NOT NULL,
    subject text NOT NULL,
    body jsonb NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_by text,
    published_at timestamp with time zone,
    published_by text,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT campaign_letters_body_check CHECK ((jsonb_typeof(body) = 'object'::text)),
    CONSTRAINT campaign_letters_check CHECK (((published_by IS NULL) OR (published_at IS NOT NULL)))
);

ALTER TABLE ONLY public.campaign_letters FORCE ROW LEVEL SECURITY;

--
-- Name: campaign_letters_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.campaign_letters_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

--
-- Name: campaign_letters_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.campaign_letters_id_seq OWNED BY public.campaign_letters.id;

--
-- Name: campaigns; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.campaigns (
    slug text NOT NULL,
    title text NOT NULL,
    ask text,
    url text,
    created_by text,
    created_at timestamp with time zone,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    kind text DEFAULT 'staff'::text NOT NULL,
    CONSTRAINT campaigns_check CHECK (((created_by IS NULL) = (created_at IS NULL))),
    CONSTRAINT campaigns_kind_check CHECK ((kind = ANY (ARRAY['pauseai-info'::text, 'code'::text, 'staff'::text]))),
    CONSTRAINT campaigns_kind_made_check CHECK (((kind = 'staff'::text) = (created_by IS NOT NULL))),
    CONSTRAINT campaigns_slug_check CHECK ((slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text)),
    CONSTRAINT campaigns_url_check CHECK ((url ~ '^https://'::text))
);

ALTER TABLE ONLY public.campaigns FORCE ROW LEVEL SECURITY;

--
-- Name: civicrm_erased; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.civicrm_erased (
    contact_id bigint NOT NULL,
    erased_at timestamp with time zone DEFAULT now() NOT NULL,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL
);

ALTER TABLE ONLY public.civicrm_erased FORCE ROW LEVEL SECURITY;

--
-- Name: civicrm_updates; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.civicrm_updates (
    id bigint NOT NULL,
    opt_out_id bigint,
    choice_id bigint,
    change text NOT NULL,
    list text,
    email text,
    contact_id bigint,
    occurred_at timestamp with time zone NOT NULL,
    source text NOT NULL,
    wording text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    tries integer DEFAULT 0 NOT NULL,
    tried_at timestamp with time zone,
    status text,
    reason text,
    answered_at timestamp with time zone,
    phone text,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT civicrm_updates_change_check CHECK ((change = ANY (ARRAY['unsubscribe'::text, 'resubscribe'::text, 'no_bulk_email'::text, 'allow_bulk_email'::text, 'do_not_sms'::text, 'do_not_phone'::text]))),
    CONSTRAINT civicrm_updates_check CHECK ((num_nonnulls(opt_out_id, choice_id) = 1)),
    CONSTRAINT civicrm_updates_check1 CHECK (((choice_id IS NOT NULL) = (change = ANY (ARRAY['allow_bulk_email'::text, 'resubscribe'::text])))),
    CONSTRAINT civicrm_updates_check2 CHECK (((change = ANY (ARRAY['unsubscribe'::text, 'resubscribe'::text])) = (list IS NOT NULL))),
    CONSTRAINT civicrm_updates_check3 CHECK (((change = ANY (ARRAY['allow_bulk_email'::text, 'resubscribe'::text])) = (wording IS NOT NULL))),
    CONSTRAINT civicrm_updates_check4 CHECK (((status IS NULL) = (answered_at IS NULL))),
    CONSTRAINT civicrm_updates_email_check CHECK ((email = lower(email))),
    CONSTRAINT civicrm_updates_email_or_phone CHECK ((num_nonnulls(email, phone) = 1)),
    CONSTRAINT civicrm_updates_list_check CHECK ((list = ANY (ARRAY['newsletter'::text, 'volunteer_updates'::text]))),
    CONSTRAINT civicrm_updates_phone CHECK (((phone IS NOT NULL) = (change = ANY (ARRAY['do_not_sms'::text, 'do_not_phone'::text])))),
    CONSTRAINT civicrm_updates_phone_check CHECK ((NOT (((phone)::public.phone)::text IS DISTINCT FROM phone))),
    CONSTRAINT civicrm_updates_status_check CHECK ((status = ANY (ARRAY['accepted'::text, 'refused'::text, 'invalid'::text])))
);

ALTER TABLE ONLY public.civicrm_updates FORCE ROW LEVEL SECURITY;

--
-- Name: civicrm_updates_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.civicrm_updates ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.civicrm_updates_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: conference_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.conference_events (
    conference_id bigint NOT NULL,
    luma_event_id text NOT NULL,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL
);

ALTER TABLE ONLY public.conference_events FORCE ROW LEVEL SECURITY;

--
-- Name: conference_signups; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.conference_signups (
    id bigint NOT NULL,
    conference_id bigint NOT NULL,
    entry_id bigint NOT NULL,
    answers jsonb DEFAULT '[]'::jsonb NOT NULL,
    bed text,
    bed_decided_by text,
    bed_decided_at timestamp with time zone,
    nights date[],
    hotel_confirmed_at timestamp with time zone,
    note text,
    nights_link_hash text,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT conference_signups_answers_check CHECK ((jsonb_typeof(answers) = 'array'::text)),
    CONSTRAINT conference_signups_bed_check CHECK ((bed = ANY (ARRAY['waiting'::text, 'approved'::text, 'declined'::text]))),
    CONSTRAINT conference_signups_bed_decided_by_check CHECK ((bed_decided_by = lower(bed_decided_by))),
    CONSTRAINT conference_signups_check CHECK (((bed_decided_by IS NULL) = (bed_decided_at IS NULL))),
    CONSTRAINT conference_signups_check1 CHECK (((COALESCE(bed, ''::text) = ANY (ARRAY['approved'::text, 'declined'::text])) = (bed_decided_at IS NOT NULL))),
    CONSTRAINT conference_signups_note_check CHECK ((note <> ''::text))
);

ALTER TABLE ONLY public.conference_signups FORCE ROW LEVEL SECURITY;

--
-- Name: conference_signups_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.conference_signups_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

--
-- Name: conference_signups_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.conference_signups_id_seq OWNED BY public.conference_signups.id;

--
-- Name: conferences; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.conferences (
    id bigint NOT NULL,
    slug text NOT NULL,
    name text NOT NULL,
    nights date[] DEFAULT '{}'::date[] NOT NULL,
    created_by text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT conferences_created_by_check CHECK ((created_by = lower(created_by))),
    CONSTRAINT conferences_name_check CHECK ((name <> ''::text)),
    CONSTRAINT conferences_slug_check CHECK ((slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text))
);

ALTER TABLE ONLY public.conferences FORCE ROW LEVEL SECURITY;

--
-- Name: conferences_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.conferences_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

--
-- Name: conferences_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.conferences_id_seq OWNED BY public.conferences.id;

--
-- Name: forms; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.forms (
    form text NOT NULL,
    yes_email boolean NOT NULL,
    yes_text boolean NOT NULL,
    number_gives_event_texts boolean DEFAULT false NOT NULL,
    stop_always_wins boolean DEFAULT false NOT NULL,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    email_gives_newsletter boolean DEFAULT false NOT NULL,
    CONSTRAINT forms_form_check CHECK ((form <> ''::text))
);

ALTER TABLE ONLY public.forms FORCE ROW LEVEL SECURITY;

--
-- Name: preference_choices; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.preference_choices (
    id bigint NOT NULL,
    address text NOT NULL,
    way text NOT NULL,
    topic text NOT NULL,
    wording text NOT NULL,
    chosen_at timestamp with time zone DEFAULT now() NOT NULL,
    refused_at timestamp with time zone,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT preference_choices_check CHECK (((way <> 'email'::text) OR (address = lower(address)))),
    CONSTRAINT preference_choices_check1 CHECK (((topic <> 'bulk'::text) OR (way = 'email'::text))),
    CONSTRAINT preference_choices_check2 CHECK (((refused_at IS NULL) OR (topic = 'bulk'::text))),
    CONSTRAINT preference_choices_number_check CHECK (((way = 'email'::text) OR (NOT (((address)::public.phone)::text IS DISTINCT FROM address)))),
    CONSTRAINT preference_choices_topic_check CHECK ((topic = ANY (ARRAY['newsletter'::text, 'events'::text, 'volunteering'::text, 'bulk'::text]))),
    CONSTRAINT preference_choices_way_check CHECK ((way = ANY (ARRAY['email'::text, 'text'::text, 'call'::text]))),
    CONSTRAINT preference_choices_wording_check CHECK ((wording <> ''::text))
);

ALTER TABLE ONLY public.preference_choices FORCE ROW LEVEL SECURITY;

--
-- Name: consent_answers; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.consent_answers WITH (security_invoker='true') AS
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

--
-- Name: email_blocks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.email_blocks (
    address text NOT NULL,
    problem_id bigint NOT NULL,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT email_blocks_address_check CHECK ((address = lower(address)))
);

ALTER TABLE ONLY public.email_blocks FORCE ROW LEVEL SECURITY;

--
-- Name: email_problems; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.email_problems (
    id bigint NOT NULL,
    at timestamp with time zone DEFAULT now() NOT NULL,
    address text NOT NULL,
    message_id text,
    kind text NOT NULL,
    reason text DEFAULT ''::text NOT NULL,
    can_reset boolean NOT NULL,
    details jsonb DEFAULT '{}'::jsonb NOT NULL,
    gmail_message_id text,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT email_problems_address_check CHECK ((address = lower(address))),
    CONSTRAINT email_problems_check CHECK (((kind <> 'complaint'::text) OR (NOT can_reset))),
    CONSTRAINT email_problems_kind_check CHECK ((kind = ANY (ARRAY['hard'::text, 'soft'::text, 'complaint'::text, 'hold'::text])))
);

ALTER TABLE ONLY public.email_problems FORCE ROW LEVEL SECURITY;

--
-- Name: consent_stops; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.consent_stops WITH (security_invoker='true') AS
 SELECT b.address,
    'email'::text AS way,
    1 AS rank,
    'blocked'::text AS reason,
    p.at,
    p.kind AS source
   FROM (public.email_blocks b
     JOIN public.email_problems p ON ((p.id = b.problem_id)))
UNION ALL
 SELECT c.email AS address,
    'email'::text AS way,
    2 AS rank,
    'do-not-email'::text AS reason,
    min(c.do_not_email_since) AS at,
    'civicrm'::text AS source
   FROM public.civicrm_contacts c
  WHERE (c.do_not_email AND (c.email IS NOT NULL))
  GROUP BY c.email
UNION ALL
 SELECT c.email AS address,
    'email'::text AS way,
    3 AS rank,
    'no-bulk-email'::text AS reason,
    min(c.no_bulk_email_since) AS at,
    'civicrm'::text AS source
   FROM public.civicrm_contacts c
  WHERE (c.no_bulk_email AND (c.email IS NOT NULL) AND (c.no_bulk_email_since > COALESCE(( SELECT max(p.chosen_at) AS max
           FROM public.preference_choices p
          WHERE ((p.way = 'email'::text) AND (p.address = c.email) AND (p.topic = 'bulk'::text) AND (p.refused_at IS NULL))), '-infinity'::timestamp with time zone)))
  GROUP BY c.email
UNION ALL
 SELECT c.phone AS address,
    'text'::text AS way,
    2 AS rank,
    'do-not-sms'::text AS reason,
    min(c.do_not_sms_since) AS at,
    'civicrm'::text AS source
   FROM public.civicrm_contacts c
  WHERE (c.do_not_sms AND (c.phone IS NOT NULL))
  GROUP BY c.phone
UNION ALL
 SELECT c.phone AS address,
    'call'::text AS way,
    2 AS rank,
    'do-not-phone'::text AS reason,
    min(c.do_not_phone_since) AS at,
    'civicrm'::text AS source
   FROM public.civicrm_contacts c
  WHERE (c.do_not_phone AND (c.phone IS NOT NULL))
  GROUP BY c.phone
UNION ALL
 SELECT o.address,
    o.way,
        CASE
            WHEN (o.list = 'all'::text) THEN 2
            ELSE 3
        END AS rank,
        CASE
            WHEN (o.way <> 'email'::text) THEN 'unsubscribed'::text
            WHEN (o.list = 'all'::text) THEN 'do-not-email'::text
            ELSE 'no-bulk-email'::text
        END AS reason,
    o.unsubscribed_at AS at,
    o.source
   FROM public.opt_outs o
  WHERE ((o.list = ANY (ARRAY['all'::text, 'bulk'::text])) AND (o.resubscribed_at IS NULL));

--
-- Name: contact_permissions; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.contact_permissions WITH (security_invoker='true') AS
 SELECT a.topic,
    a.way,
        CASE
            WHEN (a.way = 'email'::text) THEN 'email'::text
            ELSE 'phone'::text
        END AS channel,
    a.address,
        CASE
            WHEN (s.reason IS NULL) THEN a.send
            ELSE 'no'::text
        END AS send,
    COALESCE(s.reason, a.reason) AS reason,
        CASE
            WHEN (s.reason IS NULL) THEN a.at
            ELSE s.at
        END AS at,
        CASE
            WHEN (s.reason IS NULL) THEN a.source
            ELSE s.source
        END AS source
   FROM (( SELECT DISTINCT ON (f.address, f.way, f.topic) f.address,
            f.way,
            f.topic,
            f.kind,
            f.send,
            f.reason,
            f.at,
            f.source
           FROM ( SELECT consent_answers.address,
                    consent_answers.way,
                    consent_answers.topic,
                    consent_answers.kind,
                    consent_answers.send,
                    consent_answers.reason,
                    consent_answers.at,
                    consent_answers.source
                   FROM public.consent_answers
                UNION ALL
                 SELECT c.email,
                    'email'::text,
                    t.topic,
                    'known'::text,
                    'no'::text,
                    NULL::text,
                    NULL::timestamp with time zone,
                    NULL::text
                   FROM (public.civicrm_contacts c
                     JOIN ( VALUES ('newsletter'::text), ('volunteering'::text)) t(topic) ON (((t.topic = 'newsletter'::text) OR (c.volunteer_updates <> 'not_on_list'::text))))
                  WHERE (c.email IS NOT NULL)
                UNION ALL
                 SELECT c.phone,
                    t.way,
                    t.topic,
                    'known'::text,
                    'no'::text,
                    NULL::text,
                    NULL::timestamp with time zone,
                    NULL::text
                   FROM public.civicrm_contacts c,
                    ( VALUES ('volunteering'::text,'call'::text), ('volunteering'::text,'text'::text), ('newsletter'::text,'text'::text)) t(topic, way)
                  WHERE (c.phone IS NOT NULL)
                UNION ALL
                 SELECT o.address,
                    o.way,
                    t.topic,
                    'known'::text,
                    'no'::text,
                    NULL::text,
                    NULL::timestamp with time zone,
                    NULL::text
                   FROM (public.opt_outs o
                     JOIN ( VALUES ('newsletter'::text,'text'::text), ('events'::text,'text'::text), ('volunteering'::text,'text'::text), ('volunteering'::text,'call'::text)) t(topic, way) ON ((t.way = o.way)))
                  WHERE ((o.list = 'all'::text) AND (o.way <> 'email'::text) AND (o.resubscribed_at IS NULL))) f
          ORDER BY f.address, f.way, f.topic, (f.kind = 'said'::text) DESC, (f.kind = 'known'::text), ((f.kind = 'said'::text) AND (f.at IS NULL)) DESC, f.at DESC NULLS LAST, (f.send = 'no'::text) DESC) a
     LEFT JOIN ( SELECT DISTINCT ON (s_1.address, s_1.way) s_1.address,
            s_1.way,
            s_1.rank,
            s_1.reason,
            s_1.at,
            s_1.source
           FROM public.consent_stops s_1
          ORDER BY s_1.address, s_1.way, s_1.rank, s_1.at) s ON (((s.address = a.address) AND (s.way = a.way))))
  WHERE ((a.kind <> 'known'::text) OR (s.reason IS NOT NULL));

--
-- Name: contact_unsubscribes; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.contact_unsubscribes WITH (security_invoker='true') AS
 SELECT o.way,
    o.list AS topic,
    o.address,
    p.send,
    p.reason,
    p.at,
    p.source
   FROM (public.opt_outs o
     JOIN public.contact_permissions p ON (((p.address = o.address) AND (p.way = o.way) AND (p.topic = o.list))))
  WHERE ((o.resubscribed_at IS NULL) AND (p.reason = 'unsubscribed'::text) AND (o.list = ANY (ARRAY['newsletter'::text, 'events'::text, 'volunteering'::text])));

--
-- Name: deals_with; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.deals_with (
    email text NOT NULL,
    part text CONSTRAINT deals_with_category_not_null NOT NULL,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL
);

ALTER TABLE ONLY public.deals_with FORCE ROW LEVEL SECURITY;

--
-- Name: email_erased; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.email_erased (
    email_hash text NOT NULL,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL
);

ALTER TABLE ONLY public.email_erased FORCE ROW LEVEL SECURITY;

--
-- Name: email_permissions; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.email_permissions WITH (security_invoker='true') AS
 SELECT topic,
    address,
    send,
    reason,
    at,
    source
   FROM public.contact_permissions p
  WHERE (channel = 'email'::text);

--
-- Name: email_problems_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.email_problems ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.email_problems_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: email_sends; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.email_sends (
    send_id bigint NOT NULL,
    provider text NOT NULL,
    rfc_message_id text,
    gmail_thread_id text,
    subject text,
    sender text,
    imported boolean DEFAULT false CONSTRAINT email_sends_imported_not_null1 NOT NULL,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint CONSTRAINT email_sends_org_id_not_null1 NOT NULL,
    CONSTRAINT email_sends_gmail_sender CHECK (((provider <> 'gmail'::text) OR (sender IS NOT NULL))),
    CONSTRAINT email_sends_provider_check CHECK ((provider = ANY (ARRAY['postmark'::text, 'gmail'::text]))),
    CONSTRAINT email_sends_sender_check1 CHECK ((sender = lower(sender)))
);

ALTER TABLE ONLY public.email_sends FORCE ROW LEVEL SECURITY;

--
-- Name: errors_seen; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.errors_seen (
    id bigint NOT NULL,
    key text NOT NULL,
    kind text NOT NULL,
    route text NOT NULL,
    name text NOT NULL,
    code text,
    words text NOT NULL,
    latest_words text NOT NULL,
    latest_stack text,
    latest_browser text,
    first_seen timestamp with time zone DEFAULT now() NOT NULL,
    last_seen timestamp with time zone DEFAULT now() NOT NULL,
    count integer DEFAULT 1 NOT NULL,
    alerted_at timestamp with time zone,
    alerted_count integer DEFAULT 0 NOT NULL,
    done_at timestamp with time zone,
    done_by text,
    org_id smallint,
    CONSTRAINT errors_seen_check CHECK ((last_seen >= first_seen)),
    CONSTRAINT errors_seen_check1 CHECK (((alerted_count >= 0) AND (alerted_count <= count))),
    CONSTRAINT errors_seen_check2 CHECK (((alerted_at IS NULL) = (alerted_count = 0))),
    CONSTRAINT errors_seen_check3 CHECK (((latest_browser IS NULL) OR (kind = ANY (ARRAY['browser-page'::text, 'browser-other'::text])))),
    CONSTRAINT errors_seen_count_check CHECK ((count > 0)),
    CONSTRAINT errors_seen_done CHECK (((done_at IS NULL) = (done_by IS NULL))),
    CONSTRAINT errors_seen_kind_check CHECK ((kind = ANY (ARRAY['render'::text, 'route'::text, 'action'::text, 'proxy'::text, 'problem'::text, 'browser-page'::text, 'browser-other'::text])))
);

ALTER TABLE ONLY public.errors_seen FORCE ROW LEVEL SECURITY;

--
-- Name: errors_seen_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.errors_seen ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.errors_seen_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: event_docs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.event_docs (
    event_id text NOT NULL,
    url text NOT NULL,
    set_by text NOT NULL,
    set_at timestamp with time zone DEFAULT now() NOT NULL,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT event_docs_url_check CHECK ((url ~ '^https://(docs|drive)\.google\.com/'::text))
);

ALTER TABLE ONLY public.event_docs FORCE ROW LEVEL SECURITY;

--
-- Name: event_owners; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.event_owners (
    event_id text NOT NULL,
    owner text NOT NULL,
    assigned_by text NOT NULL,
    assigned_at timestamp with time zone DEFAULT now() NOT NULL,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL
);

ALTER TABLE ONLY public.event_owners FORCE ROW LEVEL SECURITY;

--
-- Name: form_entries_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.form_entries ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.form_entries_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: gmail_connections; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.gmail_connections (
    email text NOT NULL,
    token bytea NOT NULL,
    connected_at timestamp with time zone DEFAULT now() NOT NULL,
    history_id text NOT NULL,
    name text DEFAULT ''::text NOT NULL,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL
);

ALTER TABLE ONLY public.gmail_connections FORCE ROW LEVEL SECURITY;

--
-- Name: import_runs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.import_runs (
    id bigint NOT NULL,
    at timestamp with time zone DEFAULT now() NOT NULL,
    job text NOT NULL,
    started_by text,
    status text NOT NULL,
    error text,
    result jsonb DEFAULT '{}'::jsonb NOT NULL,
    decided_by text,
    decided_at timestamp with time zone,
    problems jsonb DEFAULT '[]'::jsonb NOT NULL,
    failure jsonb,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    tried_again boolean DEFAULT false NOT NULL,
    CONSTRAINT import_runs_failed CHECK (((status = 'failed'::text) = ((error IS NOT NULL) OR (failure IS NOT NULL)))),
    CONSTRAINT import_runs_job_check CHECK ((job = ANY (ARRAY['import-parliament'::text, 'import-scottish-parliament'::text, 'import-senedd'::text, 'import-ni-assembly'::text, 'import-controlai'::text, 'import-controlai-statement'::text, 'import-edm'::text, 'import-luma'::text, 'read-gmail'::text, 'send-mailings'::text, 'tidy-logs'::text, 'import-civicrm'::text, 'import-press'::text, 'import-postal-codes'::text]))),
    CONSTRAINT import_runs_status_check CHECK ((status = ANY (ARRAY['ok'::text, 'failed'::text, 'unchanged'::text, 'held'::text, 'applied'::text, 'discarded'::text])))
);

ALTER TABLE ONLY public.import_runs FORCE ROW LEVEL SECURITY;

--
-- Name: import_runs_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.import_runs ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.import_runs_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: job_presses; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.job_presses (
    job text NOT NULL,
    started_by text NOT NULL,
    started_at timestamp with time zone DEFAULT now() NOT NULL,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL
);

ALTER TABLE ONLY public.job_presses FORCE ROW LEVEL SECURITY;

--
-- Name: letter_answers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.letter_answers (
    id bigint NOT NULL,
    reply_id bigint NOT NULL,
    draft_id uuid NOT NULL,
    sent_by text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    kept_id bigint,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT letter_answers_sent_by_check CHECK ((sent_by = lower(sent_by)))
);

ALTER TABLE ONLY public.letter_answers FORCE ROW LEVEL SECURITY;

--
-- Name: letter_answers_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.letter_answers ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.letter_answers_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: letter_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.letter_events (
    id bigint NOT NULL,
    letter_id bigint NOT NULL,
    at timestamp with time zone DEFAULT now() NOT NULL,
    status text NOT NULL,
    details jsonb DEFAULT '{}'::jsonb NOT NULL,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT letter_events_status_check CHECK ((status = ANY (ARRAY['queued'::text, 'sent'::text, 'uncertain'::text, 'failed'::text, 'skipped'::text, 'bounced'::text, 'spam_complaint'::text, 'copy_sent'::text, 'copy_held'::text, 'copy_uncertain'::text, 'copy_delayed'::text, 'copy_bounced'::text, 'replied'::text, 'auto_reply'::text, 'not_relayed'::text, 'relay_queued'::text, 'relay_held'::text, 'relayed'::text, 'relay_uncertain'::text, 'relay_delayed'::text, 'relay_bounced'::text, 'notice'::text, 'office_told'::text, 'sending'::text])))
);

ALTER TABLE ONLY public.letter_events FORCE ROW LEVEL SECURITY;

--
-- Name: letter_events_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.letter_events ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.letter_events_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: letter_relays; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.letter_relays (
    id bigint NOT NULL,
    letter_id bigint NOT NULL,
    reply_id bigint NOT NULL,
    to_supporter boolean NOT NULL,
    status text NOT NULL,
    reason text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    sent_at timestamp with time zone,
    rfc_message_id text,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT letter_relays_check CHECK (((status <> ALL (ARRAY['sent'::text, 'bounced'::text])) OR (sent_at IS NOT NULL))),
    CONSTRAINT letter_relays_status_check CHECK ((status = ANY (ARRAY['queued'::text, 'sending'::text, 'sent'::text, 'held'::text, 'bounced'::text, 'uncertain'::text])))
);

ALTER TABLE ONLY public.letter_relays FORCE ROW LEVEL SECURITY;

--
-- Name: letter_relays_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.letter_relays ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.letter_relays_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: letter_replies; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.letter_replies (
    id bigint NOT NULL,
    letter_id bigint NOT NULL,
    account text NOT NULL,
    gmail_message_id text,
    gmail_thread_id text,
    rfc_message_id text,
    from_address text NOT NULL,
    from_name text DEFAULT ''::text NOT NULL,
    subject text DEFAULT ''::text NOT NULL,
    at timestamp with time zone NOT NULL,
    from_us boolean NOT NULL,
    blob_key text NOT NULL,
    size integer NOT NULL,
    from_supporter boolean DEFAULT false NOT NULL,
    dealt_by text,
    dealt_at timestamp with time zone,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT letter_replies_account_check CHECK ((account = lower(account))),
    CONSTRAINT letter_replies_dealt CHECK (((dealt_by IS NULL) = (dealt_at IS NULL))),
    CONSTRAINT letter_replies_dealt_by_check CHECK ((dealt_by = lower(dealt_by))),
    CONSTRAINT letter_replies_dealt_theirs CHECK (((dealt_by IS NULL) OR (NOT from_us))),
    CONSTRAINT letter_replies_from_address_check CHECK ((from_address = lower(from_address))),
    CONSTRAINT letter_replies_gmail_ids CHECK (((gmail_message_id IS NULL) = (gmail_thread_id IS NULL))),
    CONSTRAINT letter_replies_size_check CHECK ((size >= 0))
);

ALTER TABLE ONLY public.letter_replies FORCE ROW LEVEL SECURITY;

--
-- Name: letter_replies_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.letter_replies ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.letter_replies_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: letters_from_pauseai; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.letters_from_pauseai (
    id bigint NOT NULL,
    kind text DEFAULT 'pauseai'::text NOT NULL,
    mailing_id bigint NOT NULL,
    airtable_id text,
    personalised boolean DEFAULT false NOT NULL,
    merge_values jsonb,
    skip_reason text,
    own_text text,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT letters_from_pauseai_kind_check CHECK ((kind = 'pauseai'::text)),
    CONSTRAINT letters_from_pauseai_skip_reason_check CHECK ((skip_reason = ANY (ARRAY['blocked'::text, 'left-office'::text, 'no-email'::text])))
);

ALTER TABLE ONLY public.letters_from_pauseai FORCE ROW LEVEL SECURITY;

--
-- Name: letters_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.letters ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.letters_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: luma_erased; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.luma_erased (
    user_id text NOT NULL,
    erased_at timestamp with time zone DEFAULT now() NOT NULL,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL
);

ALTER TABLE ONLY public.luma_erased FORCE ROW LEVEL SECURITY;

--
-- Name: luma_import_state; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.luma_import_state (
    list text NOT NULL,
    full_pass_at timestamp with time zone,
    cursor text DEFAULT ''::text NOT NULL,
    pass_started_at timestamp with time zone,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT luma_import_state_list_check CHECK ((list = ANY (ARRAY['events'::text, 'contacts'::text])))
);

ALTER TABLE ONLY public.luma_import_state FORCE ROW LEVEL SECURITY;

--
-- Name: mailing_attachments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mailing_attachments (
    id bigint NOT NULL,
    mailing_id bigint NOT NULL,
    filename text NOT NULL,
    content_type text NOT NULL,
    content bytea NOT NULL,
    added_at timestamp with time zone DEFAULT now() NOT NULL,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT mailing_attachments_content_check CHECK ((octet_length(content) <= 10485760)),
    CONSTRAINT mailing_attachments_filename_check CHECK ((filename <> ''::text))
);

ALTER TABLE ONLY public.mailing_attachments FORCE ROW LEVEL SECURITY;

--
-- Name: mailing_attachments_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.mailing_attachments ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.mailing_attachments_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: mailings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mailings (
    id bigint NOT NULL,
    title text NOT NULL,
    ask text,
    airtable_field text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    airtable_sent_between tstzrange,
    audience text NOT NULL,
    channel text NOT NULL,
    topic text,
    filter jsonb,
    subject text DEFAULT ''::text NOT NULL,
    body jsonb,
    created_by text,
    sent_from text,
    from_name text,
    due_at timestamp with time zone,
    state text NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    opened_at timestamp with time zone DEFAULT now() NOT NULL,
    imported_text jsonb,
    imported_text_approximate boolean DEFAULT false NOT NULL,
    old_letters_key text,
    also_topics text[] DEFAULT '{}'::text[] NOT NULL,
    waiting_since timestamp with time zone,
    wait_reason text,
    gave_up boolean DEFAULT false NOT NULL,
    try_failed_at timestamp with time zone,
    failed_in_a_row integer DEFAULT 0 NOT NULL,
    held_back_since timestamp with time zone,
    held_back_told boolean DEFAULT false NOT NULL,
    wait_said text,
    pasted jsonb,
    finish_minutes integer,
    wait_failure jsonb,
    template_id bigint,
    to_going boolean DEFAULT false NOT NULL,
    after_days integer,
    after_what text,
    ends_at timestamp with time zone,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    provider text NOT NULL,
    CONSTRAINT mailings_after_days_check CHECK ((after_days >= 0)),
    CONSTRAINT mailings_after_what_check CHECK ((after_what = ANY (ARRAY['event-signup'::text, 'first-seen'::text]))),
    CONSTRAINT mailings_also_topics CHECK (((cardinality(also_topics) = 0) OR ((topic IS NOT NULL) AND (NOT (topic = ANY (also_topics)))))),
    CONSTRAINT mailings_also_topics_check CHECK ((also_topics <@ ARRAY['newsletter'::text, 'events'::text, 'volunteering'::text])),
    CONSTRAINT mailings_audience_check CHECK ((audience = ANY (ARRAY['politicians'::text, 'supporters'::text]))),
    CONSTRAINT mailings_box_or_dates CHECK (((airtable_field IS NULL) OR (airtable_sent_between IS NULL))),
    CONSTRAINT mailings_channel_check CHECK ((channel = ANY (ARRAY['email'::text, 'text'::text]))),
    CONSTRAINT mailings_created_by_check CHECK ((created_by = lower(created_by))),
    CONSTRAINT mailings_ends_rolling CHECK (((ends_at IS NULL) OR (after_days IS NOT NULL))),
    CONSTRAINT mailings_failed_in_a_row_check CHECK ((failed_in_a_row >= 0)),
    CONSTRAINT mailings_finish_minutes CHECK (((finish_minutes IS NULL) OR ((audience = 'supporters'::text) AND ((finish_minutes >= 1) AND (finish_minutes <= ((7 * 24) * 60)))))),
    CONSTRAINT mailings_gave_up CHECK (((NOT gave_up) OR ((state = 'cancelled'::text) AND (wait_reason IS NOT NULL)))),
    CONSTRAINT mailings_going_under_no_topic CHECK ((NOT (to_going AND (topic IS NOT NULL)))),
    CONSTRAINT mailings_imported_or_written CHECK ((((airtable_field IS NOT NULL) OR (airtable_sent_between IS NOT NULL)) = ((body IS NULL) AND (filter IS NULL) AND (created_by IS NULL)))),
    CONSTRAINT mailings_imported_sent CHECK (((body IS NOT NULL) OR (state = 'sent'::text))),
    CONSTRAINT mailings_imported_text CHECK (((imported_text IS NULL) OR (body IS NULL))),
    CONSTRAINT mailings_politicians_by_email CHECK (((audience = 'supporters'::text) OR (channel = 'email'::text))),
    CONSTRAINT mailings_politicians_by_gmail CHECK (((audience = 'supporters'::text) OR (provider = 'gmail'::text))),
    CONSTRAINT mailings_provider_channel CHECK ((((channel = 'email'::text) AND (provider = ANY (ARRAY['postmark'::text, 'gmail'::text]))) OR ((channel = 'text'::text) AND (provider = 'whatsapp'::text)))),
    CONSTRAINT mailings_provider_check CHECK ((provider = ANY (ARRAY['postmark'::text, 'gmail'::text, 'whatsapp'::text]))),
    CONSTRAINT mailings_rolling CHECK (((after_days IS NULL) = (after_what IS NULL))),
    CONSTRAINT mailings_rolling_no_finish CHECK (((after_days IS NULL) OR (finish_minutes IS NULL))),
    CONSTRAINT mailings_rolling_supporters CHECK (((after_days IS NULL) OR (audience = 'supporters'::text))),
    CONSTRAINT mailings_scheduled_complete CHECK (((body IS NULL) OR (state = 'draft'::text) OR ((due_at IS NOT NULL) AND (sent_from IS NOT NULL) AND (from_name IS NOT NULL)))),
    CONSTRAINT mailings_sent_from_check CHECK ((sent_from = lower(sent_from))),
    CONSTRAINT mailings_state_check CHECK ((state = ANY (ARRAY['draft'::text, 'scheduled'::text, 'sending'::text, 'sent'::text, 'cancelled'::text]))),
    CONSTRAINT mailings_template_for_texts CHECK (((template_id IS NULL) OR (channel = 'text'::text))),
    CONSTRAINT mailings_topic_check CHECK ((topic = ANY (ARRAY['newsletter'::text, 'events'::text, 'volunteering'::text]))),
    CONSTRAINT mailings_topic_or_going CHECK (((audience = 'supporters'::text) = (to_going OR (topic IS NOT NULL)))),
    CONSTRAINT mailings_wait_failure CHECK (((wait_failure IS NULL) OR (wait_reason = 'civicrm'::text))),
    CONSTRAINT mailings_wait_reason_check CHECK ((wait_reason = ANY (ARRAY['civicrm'::text, 'pull'::text, 'limit'::text, 'template'::text, 'late'::text, 'failing'::text, 'approval'::text]))),
    CONSTRAINT mailings_wait_said CHECK (((wait_said IS NULL) OR (wait_reason = 'civicrm'::text))),
    CONSTRAINT mailings_waiting CHECK (((waiting_since IS NULL) = (wait_reason IS NULL)))
);

ALTER TABLE ONLY public.mailings FORCE ROW LEVEL SECURITY;

--
-- Name: mailings_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.mailings ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.mailings_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: not_emailed; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.not_emailed (
    email text NOT NULL,
    part text CONSTRAINT not_emailed_category_not_null NOT NULL,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL
);

ALTER TABLE ONLY public.not_emailed FORCE ROW LEVEL SECURITY;

--
-- Name: notable_people_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.notable_people ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.notable_people_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: notes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notes (
    id bigint NOT NULL,
    supporter_id bigint,
    notable_person_id bigint,
    body text NOT NULL,
    written_by text NOT NULL,
    created_at timestamp with time zone NOT NULL,
    edited_at timestamp with time zone,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT notes_body_check CHECK ((btrim(body) <> ''::text)),
    CONSTRAINT notes_check CHECK (((supporter_id IS NULL) <> (notable_person_id IS NULL)))
);

ALTER TABLE ONLY public.notes FORCE ROW LEVEL SECURITY;

--
-- Name: notes_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.notes ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.notes_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: notification_sends; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notification_sends (
    notification_id bigint NOT NULL,
    channel text NOT NULL,
    recipient text NOT NULL,
    sent_at timestamp with time zone,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT notification_sends_channel_check CHECK ((channel = 'email'::text))
);

ALTER TABLE ONLY public.notification_sends FORCE ROW LEVEL SECURITY;

--
-- Name: notifications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notifications (
    id bigint NOT NULL,
    kind text NOT NULL,
    blocked_address text,
    mailing_id bigint,
    luma_event_id text,
    gmail_account text,
    facts jsonb DEFAULT '{}'::jsonb NOT NULL,
    opened_at timestamp with time zone DEFAULT now() NOT NULL,
    ended_at timestamp with time zone,
    ended_how text,
    ended_by text,
    template_id bigint,
    error_id bigint,
    campaign_slug text,
    conference_id bigint,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT notifications_about_one CHECK ((num_nonnulls(blocked_address, mailing_id, luma_event_id, gmail_account, template_id, error_id, campaign_slug, conference_id) <= 1)),
    CONSTRAINT notifications_check1 CHECK (((ended_at IS NULL) = (ended_how IS NULL))),
    CONSTRAINT notifications_ended_how_check CHECK ((ended_how = ANY (ARRAY['done'::text, 'dismissed'::text]))),
    CONSTRAINT notifications_kind CHECK ((kind = ANY (ARRAY['address-blocked'::text, 'mailing-replies'::text, 'campaign-replies'::text, 'broadcast-replies'::text, 'letters-not-understood'::text, 'event-untagged'::text, 'template-submitted'::text, 'template-approved'::text, 'template-rejected'::text, 'template-stopped'::text, 'template-quality'::text, 'broadcast-waiting'::text, 'broadcast-gave-up'::text, 'whatsapp-alert'::text, 'unmatched-mail'::text, 'error-seen'::text, 'waiting-room'::text, 'press-finds'::text, 'import-held'::text, 'job-failed'::text, 'job-problems'::text, 'inbox-disconnected'::text, 'gmail-disconnected'::text, 'conference-waiting'::text])))
);

ALTER TABLE ONLY public.notifications FORCE ROW LEVEL SECURITY;

--
-- Name: notifications_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.notifications_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

--
-- Name: notifications_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.notifications_id_seq OWNED BY public.notifications.id;

--
-- Name: one_off_erased; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.one_off_erased (
    account text NOT NULL,
    gmail_message_id text NOT NULL,
    rfc_sha256 text,
    erased_at timestamp with time zone DEFAULT now() NOT NULL,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL
);

ALTER TABLE ONLY public.one_off_erased FORCE ROW LEVEL SECURITY;

--
-- Name: one_off_messages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.one_off_messages (
    id bigint NOT NULL,
    thread_id bigint NOT NULL,
    account text NOT NULL,
    gmail_message_id text NOT NULL,
    gmail_thread_id text NOT NULL,
    rfc_message_id text,
    in_reply_to text[] DEFAULT '{}'::text[] NOT NULL,
    from_address text NOT NULL,
    from_name text DEFAULT ''::text NOT NULL,
    to_line text DEFAULT ''::text NOT NULL,
    cc_line text DEFAULT ''::text NOT NULL,
    addresses text[] NOT NULL,
    subject text DEFAULT ''::text NOT NULL,
    at timestamp with time zone NOT NULL,
    from_us boolean NOT NULL,
    blob_key text NOT NULL,
    size integer NOT NULL,
    quoted_addresses text[],
    quoted_names text[],
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT one_off_messages_account_check CHECK ((account = lower(account))),
    CONSTRAINT one_off_messages_check CHECK (((quoted_addresses IS NULL) = (quoted_names IS NULL))),
    CONSTRAINT one_off_messages_from_address_check CHECK ((from_address = lower(from_address))),
    CONSTRAINT one_off_messages_size_check CHECK ((size >= 0))
);

ALTER TABLE ONLY public.one_off_messages FORCE ROW LEVEL SECURITY;

--
-- Name: one_off_messages_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.one_off_messages ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.one_off_messages_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: one_off_thread_people; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.one_off_thread_people (
    thread_id bigint NOT NULL,
    notable_person_id bigint NOT NULL,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL
);

ALTER TABLE ONLY public.one_off_thread_people FORCE ROW LEVEL SECURITY;

--
-- Name: one_off_threads; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.one_off_threads (
    id bigint NOT NULL,
    subject text DEFAULT ''::text NOT NULL,
    someone_else boolean DEFAULT false NOT NULL,
    latest_at timestamp with time zone NOT NULL,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL
);

ALTER TABLE ONLY public.one_off_threads FORCE ROW LEVEL SECURITY;

--
-- Name: one_off_threads_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.one_off_threads ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.one_off_threads_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: open_letter_requests; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.open_letter_requests (
    token_hash text NOT NULL,
    form text NOT NULL,
    name text NOT NULL,
    email text NOT NULL,
    college text,
    role text NOT NULL,
    show_name boolean NOT NULL,
    contact_consent boolean NOT NULL,
    utm_source text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT open_letter_requests_college_check CHECK ((college <> ''::text)),
    CONSTRAINT open_letter_requests_email_check CHECK ((email = lower(email))),
    CONSTRAINT open_letter_requests_name_check CHECK ((name <> ''::text)),
    CONSTRAINT open_letter_requests_role_check CHECK ((role = ANY (ARRAY['undergraduate'::text, 'postgraduate'::text, 'staff'::text, 'alumni'::text])))
);

ALTER TABLE ONLY public.open_letter_requests FORCE ROW LEVEL SECURITY;

--
-- Name: open_letter_signatures; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.open_letter_signatures (
    entry_id bigint NOT NULL,
    college text,
    role text NOT NULL,
    show_name boolean NOT NULL,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT open_letter_signatures_college_check CHECK ((college <> ''::text)),
    CONSTRAINT open_letter_signatures_role_check CHECK ((role = ANY (ARRAY['undergraduate'::text, 'postgraduate'::text, 'staff'::text, 'alumni'::text])))
);

ALTER TABLE ONLY public.open_letter_signatures FORCE ROW LEVEL SECURITY;

--
-- Name: opt_outs_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.opt_outs ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.opt_outs_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: organisation_keys; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.organisation_keys (
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    service text NOT NULL,
    secret bytea NOT NULL,
    set_by text NOT NULL,
    set_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY public.organisation_keys FORCE ROW LEVEL SECURITY;

--
-- Name: organisations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.organisations (
    id smallint NOT NULL
);

--
-- Name: phone_permissions; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.phone_permissions WITH (security_invoker='true') AS
 SELECT topic,
    way,
    address,
    send,
    reason,
    at,
    source
   FROM public.contact_permissions p
  WHERE (channel = 'phone'::text);

--
-- Name: politician_addresses; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.politician_addresses (
    address text NOT NULL,
    notable_person_id bigint NOT NULL,
    source text NOT NULL,
    added_by text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    searched_at timestamp with time zone,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT politician_addresses_address_check CHECK (((address = lower(address)) AND (address ~~ '_%@_%'::text))),
    CONSTRAINT politician_addresses_check CHECK (((source = ANY (ARRAY['staff'::text, 'rejected'::text])) = (added_by IS NOT NULL))),
    CONSTRAINT politician_addresses_check1 CHECK (((searched_at IS NULL) OR (source = 'staff'::text))),
    CONSTRAINT politician_addresses_not_shared_inbox CHECK ((address <> 'contactholmember@parliament.uk'::text)),
    CONSTRAINT politician_addresses_source_check CHECK ((source = ANY (ARRAY['parliament'::text, 'office'::text, 'staff'::text, 'rejected'::text])))
);

ALTER TABLE ONLY public.politician_addresses FORCE ROW LEVEL SECURITY;

--
-- Name: politician_domains; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.politician_domains (
    domain text NOT NULL,
    notable_person_id bigint NOT NULL,
    seen_at timestamp with time zone DEFAULT now() NOT NULL,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT politician_domains_domain_check CHECK ((domain = lower(domain)))
);

ALTER TABLE ONLY public.politician_domains FORCE ROW LEVEL SECURITY;

--
-- Name: politicians; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.politicians (
    id bigint NOT NULL,
    house text NOT NULL,
    constituency text,
    party text DEFAULT ''::text NOT NULL,
    is_test boolean DEFAULT false NOT NULL,
    test_postcode text,
    kind text DEFAULT 'politician'::text NOT NULL,
    country text,
    official_id integer,
    photo_url text,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT politicians_country_check CHECK ((country = ANY (ARRAY['england'::text, 'scotland'::text, 'wales'::text, 'northern-ireland'::text]))),
    CONSTRAINT politicians_house_check CHECK ((house = ANY (ARRAY['commons'::text, 'lords'::text, 'scottish-parliament'::text, 'senedd'::text, 'ni-assembly'::text, 'other'::text]))),
    CONSTRAINT politicians_kind_check CHECK ((kind = 'politician'::text)),
    CONSTRAINT politicians_official_id CHECK (((official_id IS NULL) OR ((house <> 'other'::text) AND (NOT is_test)))),
    CONSTRAINT politicians_photo_url_check CHECK ((photo_url ~ '^https://'::text)),
    CONSTRAINT politicians_test_postcode CHECK ((is_test = (test_postcode IS NOT NULL)))
);

ALTER TABLE ONLY public.politicians FORCE ROW LEVEL SECURITY;

--
-- Name: preference_choices_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.preference_choices ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.preference_choices_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: preference_links; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.preference_links (
    token_hash text NOT NULL,
    address text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT preference_links_address_check CHECK ((address = lower(address)))
);

ALTER TABLE ONLY public.preference_links FORCE ROW LEVEL SECURITY;

--
-- Name: press_coverage; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.press_coverage (
    id bigint NOT NULL,
    outlet_id bigint NOT NULL,
    title text NOT NULL,
    medium text NOT NULL,
    url text,
    links jsonb,
    published date,
    note text,
    state text DEFAULT 'shown'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by text NOT NULL,
    updated_at timestamp with time zone,
    updated_by text,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT press_coverage_check CHECK ((num_nonnulls(url, links) = 1)),
    CONSTRAINT press_coverage_links_check CHECK (((jsonb_typeof(links) = 'array'::text) AND (jsonb_array_length(links) > 0))),
    CONSTRAINT press_coverage_medium_check CHECK ((medium = ANY (ARRAY['Article'::text, 'Video'::text, 'Photos'::text]))),
    CONSTRAINT press_coverage_state_check CHECK ((state = ANY (ARRAY['shown'::text, 'removed'::text]))),
    CONSTRAINT press_coverage_title_check CHECK ((btrim(title) <> ''::text))
);

ALTER TABLE ONLY public.press_coverage FORCE ROW LEVEL SECURITY;

--
-- Name: press_coverage_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.press_coverage_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

--
-- Name: press_coverage_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.press_coverage_id_seq OWNED BY public.press_coverage.id;

--
-- Name: press_finds; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.press_finds (
    id bigint NOT NULL,
    google_link text NOT NULL,
    title text NOT NULL,
    outlet_name text,
    site text,
    published date,
    found_at timestamp with time zone DEFAULT now() NOT NULL,
    state text DEFAULT 'unread'::text NOT NULL,
    url text,
    passage text,
    medium text,
    verdict text,
    org text,
    reason text,
    read_failure jsonb,
    reads integer DEFAULT 0 NOT NULL,
    notified_at timestamp with time zone,
    coverage_id bigint,
    note text,
    edited_at timestamp with time zone,
    decided_by text,
    decided_at timestamp with time zone,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT press_finds_check CHECK (((state = 'added'::text) = (coverage_id IS NOT NULL))),
    CONSTRAINT press_finds_check1 CHECK ((((verdict IS NULL) = (org IS NULL)) AND ((verdict IS NULL) = (reason IS NULL)))),
    CONSTRAINT press_finds_medium_check CHECK ((medium = ANY (ARRAY['Article'::text, 'Video'::text, 'Photos'::text]))),
    CONSTRAINT press_finds_org_check CHECK ((org = ANY (ARRAY['uk'::text, 'global'::text, 'us'::text, 'lookalike'::text, 'none'::text, 'unclear'::text]))),
    CONSTRAINT press_finds_state_check CHECK ((state = ANY (ARRAY['unread'::text, 'known'::text, 'waiting'::text, 'not ours'::text, 'added'::text]))),
    CONSTRAINT press_finds_verdict_check CHECK ((verdict = ANY (ARRAY['ours'::text, 'not ours'::text, 'unclear'::text])))
);

ALTER TABLE ONLY public.press_finds FORCE ROW LEVEL SECURITY;

--
-- Name: press_finds_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.press_finds_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

--
-- Name: press_finds_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.press_finds_id_seq OWNED BY public.press_finds.id;

--
-- Name: press_outlets; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.press_outlets (
    id bigint NOT NULL,
    name text NOT NULL,
    lean text,
    note text,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT press_outlets_lean_check CHECK ((lean = ANY (ARRAY['Left'::text, 'Lean Left'::text, 'Center'::text, 'Lean Right'::text, 'Right'::text]))),
    CONSTRAINT press_outlets_name_check CHECK ((btrim(name) <> ''::text))
);

ALTER TABLE ONLY public.press_outlets FORCE ROW LEVEL SECURITY;

--
-- Name: press_outlets_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.press_outlets_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

--
-- Name: press_outlets_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.press_outlets_id_seq OWNED BY public.press_outlets.id;

--
-- Name: press_search; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.press_search (
    one boolean DEFAULT true NOT NULL,
    searched_to date NOT NULL,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT press_search_one_check CHECK (one)
);

ALTER TABLE ONLY public.press_search FORCE ROW LEVEL SECURITY;

--
-- Name: press_sources; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.press_sources (
    site text NOT NULL,
    name text NOT NULL,
    kind text,
    tier smallint,
    outlet_id bigint,
    reason text,
    judged_at timestamp with time zone DEFAULT now() NOT NULL,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT press_sources_kind_check CHECK ((kind = ANY (ARRAY['uk-national'::text, 'international'::text, 'news-agency'::text, 'uk-regional'::text, 'local-elsewhere'::text, 'specialist'::text, 'student'::text, 'state-media'::text, 'press-release'::text, 'content-farm'::text, 'aggregator'::text, 'finance-crypto'::text, 'photo-agency'::text]))),
    CONSTRAINT press_sources_tier_check CHECK (((tier >= 1) AND (tier <= 4)))
);

ALTER TABLE ONLY public.press_sources FORCE ROW LEVEL SECURITY;

--
-- Name: proxies; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.proxies (
    id bigint NOT NULL,
    tag text NOT NULL,
    supporter_email text,
    notable_person_id bigint,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT proxies_check CHECK ((num_nonnulls(supporter_email, notable_person_id) = 1)),
    CONSTRAINT proxies_supporter_email_check CHECK ((supporter_email = lower(btrim(supporter_email)))),
    CONSTRAINT proxies_tag_check CHECK ((tag ~ '^[a-z0-9]+(\.[a-z0-9]+)*$'::text))
);

ALTER TABLE ONLY public.proxies FORCE ROW LEVEL SECURITY;

--
-- Name: proxies_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.proxies ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.proxies_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: saved_filters; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.saved_filters (
    id bigint NOT NULL,
    list text NOT NULL,
    name text NOT NULL,
    params jsonb NOT NULL,
    created_by text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_by text,
    updated_at timestamp with time zone,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL
);

ALTER TABLE ONLY public.saved_filters FORCE ROW LEVEL SECURITY;

--
-- Name: saved_filters_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.saved_filters_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

--
-- Name: saved_filters_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.saved_filters_id_seq OWNED BY public.saved_filters.id;

--
-- Name: send_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.send_events (
    id bigint NOT NULL,
    send_id bigint NOT NULL,
    at timestamp with time zone DEFAULT now() NOT NULL,
    kind text NOT NULL,
    details jsonb DEFAULT '{}'::jsonb NOT NULL,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT send_events_kind_check CHECK ((kind = ANY (ARRAY['delivered'::text, 'read'::text, 'failed'::text, 'bounced'::text, 'soft-bounced'::text])))
);

ALTER TABLE ONLY public.send_events FORCE ROW LEVEL SECURITY;

--
-- Name: send_events_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.send_events ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.send_events_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: sends; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sends (
    id bigint CONSTRAINT email_sends_id_not_null NOT NULL,
    at timestamp with time zone DEFAULT now() CONSTRAINT email_sends_at_not_null NOT NULL,
    purpose text CONSTRAINT email_sends_purpose_not_null NOT NULL,
    letter_id bigint,
    address text,
    outcome text CONSTRAINT email_sends_outcome_not_null NOT NULL,
    message_id text,
    provider text CONSTRAINT email_sends_backend_not_null NOT NULL,
    from_address text,
    broadcast_message_id bigint,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint CONSTRAINT email_sends_org_id_not_null NOT NULL,
    went_as text NOT NULL,
    broadcast_answer_id bigint,
    waiting_room_message_id bigint,
    CONSTRAINT sends_check CHECK (((outcome = 'sent'::text) = (message_id IS NOT NULL))),
    CONSTRAINT sends_from_address_check CHECK ((from_address = lower(from_address))),
    CONSTRAINT sends_one_message CHECK ((num_nonnulls(broadcast_message_id, broadcast_answer_id, waiting_room_message_id, letter_id) <= 1)),
    CONSTRAINT sends_outcome_check CHECK ((outcome = ANY (ARRAY['sent'::text, 'refused'::text, 'failed'::text]))),
    CONSTRAINT sends_provider_check CHECK ((provider = ANY (ARRAY['postmark'::text, 'gmail'::text, 'whatsapp'::text]))),
    CONSTRAINT sends_purpose_check CHECK ((purpose = ANY (ARRAY['letter'::text, 'forwarded-reply'::text, 'staff-login'::text, 'staff-alert'::text, 'mailing'::text, 'mailing-test'::text, 'letter-copy'::text, 'relay'::text, 'supporter-notice'::text, 'office-notice'::text, 'staff-report'::text, 'broadcast'::text, 'preferences-link'::text, 'bulk-notice'::text, 'broadcast-answer'::text, 'mailing-answer'::text, 'conference-notice'::text, 'open-letter-link'::text, 'waiting-room'::text]))),
    CONSTRAINT sends_went_as_check CHECK ((went_as = ANY (ARRAY['email'::text, 'whatsapp'::text]))),
    CONSTRAINT sends_went_as_provider CHECK (((provider = ANY (ARRAY['postmark'::text, 'gmail'::text])) = (went_as = 'email'::text)))
);

ALTER TABLE ONLY public.sends FORCE ROW LEVEL SECURITY;

--
-- Name: sends_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.sends ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.sends_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: signup_uploads_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.signup_uploads ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.signup_uploads_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: staff_accounts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.staff_accounts (
    email text NOT NULL,
    added_by text NOT NULL,
    added_at timestamp with time zone DEFAULT now() NOT NULL,
    name text,
    CONSTRAINT staff_accounts_email_check CHECK ((email = lower(email)))
);

--
-- Name: staff_nav_seen; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.staff_nav_seen (
    email text NOT NULL,
    page text NOT NULL,
    first_seen_at timestamp with time zone DEFAULT now() NOT NULL,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL
);

ALTER TABLE ONLY public.staff_nav_seen FORCE ROW LEVEL SECURITY;

--
-- Name: staff_permissions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.staff_permissions (
    email text NOT NULL,
    permissions text[] NOT NULL,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    last_login_at timestamp with time zone,
    last_seen_at timestamp with time zone
);

ALTER TABLE ONLY public.staff_permissions FORCE ROW LEVEL SECURITY;

--
-- Name: staff_sessions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.staff_sessions (
    token_hash text NOT NULL,
    email text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    remember boolean DEFAULT false NOT NULL,
    user_agent text,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL
);

ALTER TABLE ONLY public.staff_sessions FORCE ROW LEVEL SECURITY;

--
-- Name: supporter_first_seen; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.supporter_first_seen WITH (security_invoker='true') AS
 SELECT id AS supporter_id,
    ( SELECT min(i.seen_at) AS min
           FROM public.supporter_identity i
          WHERE (i.supporter_id = s.id)) AS first_seen_at
   FROM public.supporters s;

--
-- Name: supporter_links_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.supporter_links ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.supporter_links_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: supporter_merges; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.supporter_merges (
    from_id bigint NOT NULL,
    into_id bigint NOT NULL,
    merged_at timestamp with time zone DEFAULT now() NOT NULL,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL
);

ALTER TABLE ONLY public.supporter_merges FORCE ROW LEVEL SECURITY;

--
-- Name: supporters_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.supporters ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.supporters_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: supporters_listed; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.supporters_listed WITH (security_invoker='true') AS
 SELECT supporters_list.id,
    supporters_list.name,
    supporters_list.emails,
    supporters_list.email,
    supporters_list.phone,
    supporters_list.postcode,
    supporters_list.sources,
    supporters_list.luma_follows,
    supporters_list.first_seen_at,
    supporters_list.last_active_at,
    supporters_list.events,
    supporters_list.letters,
    supporters_list.member,
    supporters_list.place,
    supporters_list.basis,
    supporters_list.given,
    supporters_list.region,
    supporters_list.latitude,
    supporters_list.longitude,
    supporters_list.phones
   FROM public.supporters_list
UNION ALL
 SELECT supporters_added.id,
    supporters_added.name,
    supporters_added.emails,
    supporters_added.email,
    supporters_added.phone,
    supporters_added.postcode,
    supporters_added.sources,
    supporters_added.luma_follows,
    supporters_added.first_seen_at,
    supporters_added.last_active_at,
    supporters_added.events,
    supporters_added.letters,
    supporters_added.member,
    supporters_added.place,
    supporters_added.basis,
    supporters_added.given,
    supporters_added.country AS region,
    supporters_added.latitude,
    supporters_added.longitude,
    supporters_added.phones
   FROM public.supporters_added() supporters_added(id, name, emails, email, phone, postcode, sources, luma_follows, first_seen_at, last_active_at, events, letters, member, place, basis, given, country, latitude, longitude, phones);

--
-- Name: text_pictures; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.text_pictures (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    content bytea NOT NULL,
    content_type text NOT NULL,
    created_by text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT text_pictures_content_type_check CHECK ((content_type = ANY (ARRAY['image/jpeg'::text, 'image/png'::text])))
);

ALTER TABLE ONLY public.text_pictures FORCE ROW LEVEL SECURITY;

--
-- Name: unmatched_mail; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.unmatched_mail (
    account text NOT NULL,
    gmail_message_id text NOT NULL,
    found_at timestamp with time zone DEFAULT now() NOT NULL,
    reported_at timestamp with time zone,
    tried_at timestamp with time zone,
    sender text,
    subject text,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT unmatched_mail_account_check CHECK ((account = lower(account)))
);

ALTER TABLE ONLY public.unmatched_mail FORCE ROW LEVEL SECURITY;

--
-- Name: unreachable_numbers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.unreachable_numbers (
    number text CONSTRAINT whatsapp_unreachable_number_not_null NOT NULL,
    at timestamp with time zone DEFAULT now() CONSTRAINT whatsapp_unreachable_at_not_null NOT NULL,
    message_id bigint,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint CONSTRAINT whatsapp_unreachable_org_id_not_null NOT NULL,
    provider text NOT NULL,
    CONSTRAINT unreachable_numbers_number_check CHECK ((NOT (((number)::public.phone)::text IS DISTINCT FROM number))),
    CONSTRAINT unreachable_numbers_provider_check CHECK ((provider = 'whatsapp'::text))
);

ALTER TABLE ONLY public.unreachable_numbers FORCE ROW LEVEL SECURITY;

--
-- Name: waiting_room; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.waiting_room (
    id bigint NOT NULL,
    number public.phone NOT NULL,
    profile_name text DEFAULT ''::text NOT NULL,
    came_from text,
    asked_at timestamp with time zone,
    state text DEFAULT 'asked'::text NOT NULL,
    held_why text,
    decided_by text,
    decided_at timestamp with time zone,
    link_sent_at timestamp with time zone,
    checking_sent_at timestamp with time zone,
    entry_id bigint,
    dealt_by text,
    dealt_at timestamp with time zone,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    messaged_by text,
    messaged_at timestamp with time zone,
    CONSTRAINT waiting_room_asked CHECK (((state = 'stray'::text) = (asked_at IS NULL))),
    CONSTRAINT waiting_room_came_from_check CHECK ((came_from ~ '^[a-z0-9-]{1,40}$'::text)),
    CONSTRAINT waiting_room_check CHECK (((state = ANY (ARRAY['let-in'::text, 'dismissed'::text])) = (decided_at IS NOT NULL))),
    CONSTRAINT waiting_room_check1 CHECK (((dealt_by IS NULL) OR (dealt_at IS NOT NULL))),
    CONSTRAINT waiting_room_dealt_by_check CHECK ((dealt_by = lower(dealt_by))),
    CONSTRAINT waiting_room_messaged CHECK (((messaged_by IS NULL) = (messaged_at IS NULL))),
    CONSTRAINT waiting_room_messaged_by_check CHECK ((messaged_by = lower(messaged_by))),
    CONSTRAINT waiting_room_state_check CHECK ((state = ANY (ARRAY['stray'::text, 'asked'::text, 'held'::text, 'let-in'::text, 'dismissed'::text])))
);

ALTER TABLE ONLY public.waiting_room FORCE ROW LEVEL SECURITY;

--
-- Name: waiting_room_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.waiting_room_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

--
-- Name: waiting_room_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.waiting_room_id_seq OWNED BY public.waiting_room.id;

--
-- Name: waiting_room_links; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.waiting_room_links (
    id bigint NOT NULL,
    link text NOT NULL,
    set_by text NOT NULL,
    set_at timestamp with time zone DEFAULT now() NOT NULL,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT waiting_room_links_link_check CHECK ((link ~ '^https://chat\.whatsapp\.com/[A-Za-z0-9]+$'::text))
);

ALTER TABLE ONLY public.waiting_room_links FORCE ROW LEVEL SECURITY;

--
-- Name: waiting_room_links_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.waiting_room_links_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

--
-- Name: waiting_room_links_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.waiting_room_links_id_seq OWNED BY public.waiting_room_links.id;

--
-- Name: waiting_room_messages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.waiting_room_messages (
    id bigint NOT NULL,
    person_id bigint NOT NULL,
    at timestamp with time zone NOT NULL,
    ours boolean NOT NULL,
    kind text,
    body text,
    provider_message_id text,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    sent_by text,
    CONSTRAINT waiting_room_messages_sent_by_check CHECK ((sent_by = lower(sent_by))),
    CONSTRAINT waiting_room_messages_sent_by_ours CHECK (((sent_by IS NULL) OR ours)),
    CONSTRAINT waiting_room_messages_theirs_id CHECK (((NOT ours) OR (provider_message_id IS NULL)))
);

ALTER TABLE ONLY public.waiting_room_messages FORCE ROW LEVEL SECURITY;

--
-- Name: waiting_room_messages_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.waiting_room_messages_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

--
-- Name: waiting_room_messages_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.waiting_room_messages_id_seq OWNED BY public.waiting_room_messages.id;

--
-- Name: watchers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.watchers (
    mailing_id bigint,
    campaign_slug text,
    email text NOT NULL,
    why text NOT NULL,
    since timestamp with time zone DEFAULT now() NOT NULL,
    conference_id bigint,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT watchers_check CHECK ((num_nonnulls(mailing_id, campaign_slug, conference_id) = 1)),
    CONSTRAINT watchers_email_check CHECK ((email = lower(email))),
    CONSTRAINT watchers_why_check CHECK ((why = ANY (ARRAY['created'::text, 'submitted'::text, 'scheduled'::text, 'answered'::text, 'published'::text, 'pressed watch'::text, 'decided'::text])))
);

ALTER TABLE ONLY public.watchers FORCE ROW LEVEL SECURITY;

--
-- Name: whatsapp_erased; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.whatsapp_erased (
    number_hash text NOT NULL,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL
);

ALTER TABLE ONLY public.whatsapp_erased FORCE ROW LEVEL SECURITY;

--
-- Name: whatsapp_template_variants; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.whatsapp_template_variants (
    id bigint NOT NULL,
    name text,
    body jsonb NOT NULL,
    status text NOT NULL,
    created_by text,
    approved_at timestamp with time zone,
    rejected_at timestamp with time zone,
    rejected_reason text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    meta_name text,
    meta_id text,
    category text,
    stopped_at timestamp with time zone,
    footer text,
    deleted_at timestamp with time zone,
    deleted_by text,
    header text,
    buttons jsonb DEFAULT '[]'::jsonb NOT NULL,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT whatsapp_template_variants_category_check CHECK ((category = ANY (ARRAY['MARKETING'::text, 'UTILITY'::text, 'AUTHENTICATION'::text]))),
    CONSTRAINT whatsapp_template_variants_check CHECK (((status <> 'approved'::text) OR (approved_at IS NOT NULL))),
    CONSTRAINT whatsapp_template_variants_check1 CHECK (((status = 'rejected'::text) = (rejected_at IS NOT NULL))),
    CONSTRAINT whatsapp_template_variants_check2 CHECK (((status = 'rejected'::text) = (rejected_reason IS NOT NULL))),
    CONSTRAINT whatsapp_template_variants_created_by_check CHECK ((created_by = lower(created_by))),
    CONSTRAINT whatsapp_template_variants_deleted CHECK (((status = 'deleted'::text) = ((deleted_at IS NOT NULL) AND (deleted_by IS NOT NULL)))),
    CONSTRAINT whatsapp_template_variants_deleted_by_check CHECK ((deleted_by = lower(deleted_by))),
    CONSTRAINT whatsapp_template_variants_header_check CHECK ((header = ANY (ARRAY['location'::text, 'image'::text]))),
    CONSTRAINT whatsapp_template_variants_meta_name_check CHECK ((meta_name ~ '^[a-z0-9_]+$'::text)),
    CONSTRAINT whatsapp_template_variants_name_check CHECK ((name <> ''::text)),
    CONSTRAINT whatsapp_template_variants_named CHECK (((status = 'draft'::text) OR (name IS NOT NULL))),
    CONSTRAINT whatsapp_template_variants_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'pending'::text, 'approved'::text, 'rejected'::text, 'paused'::text, 'disabled'::text, 'deleted'::text]))),
    CONSTRAINT whatsapp_template_variants_stopped CHECK (((status = ANY (ARRAY['paused'::text, 'disabled'::text])) = (stopped_at IS NOT NULL)))
);

ALTER TABLE ONLY public.whatsapp_template_variants FORCE ROW LEVEL SECURITY;

--
-- Name: whatsapp_template_variants_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.whatsapp_template_variants ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.whatsapp_template_variants_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: whatsapp_templates; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.whatsapp_templates (
    id bigint NOT NULL,
    name text NOT NULL,
    condition text,
    default_variant_id bigint NOT NULL,
    conditional_variant_id bigint,
    created_by text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    org_id smallint DEFAULT (COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint NOT NULL,
    CONSTRAINT whatsapp_templates_conditional CHECK (((condition IS NULL) = (conditional_variant_id IS NULL))),
    CONSTRAINT whatsapp_templates_created_by_check CHECK ((created_by = lower(created_by)))
);

ALTER TABLE ONLY public.whatsapp_templates FORCE ROW LEVEL SECURITY;

--
-- Name: whatsapp_templates_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.whatsapp_templates ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.whatsapp_templates_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: campaign_letters id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.campaign_letters ALTER COLUMN id SET DEFAULT nextval('public.campaign_letters_id_seq'::regclass);

--
-- Name: conference_signups id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conference_signups ALTER COLUMN id SET DEFAULT nextval('public.conference_signups_id_seq'::regclass);

--
-- Name: conferences id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conferences ALTER COLUMN id SET DEFAULT nextval('public.conferences_id_seq'::regclass);

--
-- Name: notifications id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications ALTER COLUMN id SET DEFAULT nextval('public.notifications_id_seq'::regclass);

--
-- Name: press_coverage id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.press_coverage ALTER COLUMN id SET DEFAULT nextval('public.press_coverage_id_seq'::regclass);

--
-- Name: press_finds id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.press_finds ALTER COLUMN id SET DEFAULT nextval('public.press_finds_id_seq'::regclass);

--
-- Name: press_outlets id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.press_outlets ALTER COLUMN id SET DEFAULT nextval('public.press_outlets_id_seq'::regclass);

--
-- Name: saved_filters id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.saved_filters ALTER COLUMN id SET DEFAULT nextval('public.saved_filters_id_seq'::regclass);

--
-- Name: waiting_room id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.waiting_room ALTER COLUMN id SET DEFAULT nextval('public.waiting_room_id_seq'::regclass);

--
-- Name: waiting_room_links id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.waiting_room_links ALTER COLUMN id SET DEFAULT nextval('public.waiting_room_links_id_seq'::regclass);

--
-- Name: waiting_room_messages id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.waiting_room_messages ALTER COLUMN id SET DEFAULT nextval('public.waiting_room_messages_id_seq'::regclass);

--
-- Name: ask_kind_statuses ask_kind_statuses_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ask_kind_statuses
    ADD CONSTRAINT ask_kind_statuses_pkey PRIMARY KEY (kind, status, org_id);

--
-- Name: ask_statuses ask_statuses_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ask_statuses
    ADD CONSTRAINT ask_statuses_pkey PRIMARY KEY (notable_person_id, ask);

--
-- Name: asks asks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.asks
    ADD CONSTRAINT asks_pkey PRIMARY KEY (slug, org_id);

--
-- Name: asks asks_slug_kind_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.asks
    ADD CONSTRAINT asks_slug_kind_key UNIQUE (slug, kind, org_id);

--
-- Name: audit_log audit_log_edit_note; Type: CHECK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE public.audit_log
    ADD CONSTRAINT audit_log_edit_note CHECK (((NOT (((action = 'edit politician'::text) AND (((details -> 'changed'::text) ? 'email'::text) OR ((details -> 'changed'::text) ? 'salutation'::text))) OR (action = 'add politician address'::text))) OR (actor !~~ '%@%'::text) OR (btrim(COALESCE((details ->> 'note'::text), ''::text)) <> ''::text))) NOT VALID;

--
-- Name: audit_log audit_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_log
    ADD CONSTRAINT audit_log_pkey PRIMARY KEY (id);

--
-- Name: audit_log audit_log_unblock_note; Type: CHECK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE public.audit_log
    ADD CONSTRAINT audit_log_unblock_note CHECK (((action <> 'unblock address'::text) OR (btrim(COALESCE((details ->> 'note'::text), ''::text)) <> ''::text))) NOT VALID;

--
-- Name: broadcast_answers broadcast_answers_draft_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.broadcast_answers
    ADD CONSTRAINT broadcast_answers_draft_id_key UNIQUE (draft_id, org_id);

--
-- Name: broadcast_answers broadcast_answers_id_org_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.broadcast_answers
    ADD CONSTRAINT broadcast_answers_id_org_id_key UNIQUE (id, org_id);

--
-- Name: broadcast_answers broadcast_answers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.broadcast_answers
    ADD CONSTRAINT broadcast_answers_pkey PRIMARY KEY (id);

--
-- Name: broadcast_headers broadcast_headers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.broadcast_headers
    ADD CONSTRAINT broadcast_headers_pkey PRIMARY KEY (mailing_id, variant);

--
-- Name: broadcast_message_events broadcast_message_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.broadcast_message_events
    ADD CONSTRAINT broadcast_message_events_pkey PRIMARY KEY (id);

--
-- Name: broadcast_messages broadcast_messages_id_org_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.broadcast_messages
    ADD CONSTRAINT broadcast_messages_id_org_id_key UNIQUE (id, org_id);

--
-- Name: broadcast_messages broadcast_messages_link_token_hash_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.broadcast_messages
    ADD CONSTRAINT broadcast_messages_link_token_hash_key UNIQUE (link_token_hash);

--
-- Name: broadcast_messages broadcast_messages_mailing_id_supporter_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.broadcast_messages
    ADD CONSTRAINT broadcast_messages_mailing_id_supporter_id_key UNIQUE (mailing_id, supporter_id);

--
-- Name: broadcast_messages broadcast_messages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.broadcast_messages
    ADD CONSTRAINT broadcast_messages_pkey PRIMARY KEY (id);

--
-- Name: broadcast_messages broadcast_messages_rfc_message_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.broadcast_messages
    ADD CONSTRAINT broadcast_messages_rfc_message_id_key UNIQUE (rfc_message_id, org_id);

--
-- Name: broadcast_replies broadcast_replies_gmail_message_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.broadcast_replies
    ADD CONSTRAINT broadcast_replies_gmail_message_id_key UNIQUE (gmail_message_id, org_id);

--
-- Name: broadcast_replies broadcast_replies_id_org_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.broadcast_replies
    ADD CONSTRAINT broadcast_replies_id_org_id_key UNIQUE (id, org_id);

--
-- Name: broadcast_replies broadcast_replies_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.broadcast_replies
    ADD CONSTRAINT broadcast_replies_pkey PRIMARY KEY (id);

--
-- Name: broadcast_replies broadcast_replies_provider_message_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.broadcast_replies
    ADD CONSTRAINT broadcast_replies_provider_message_id_key UNIQUE (provider_message_id, org_id);

--
-- Name: campaign_letters campaign_letters_id_campaign_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.campaign_letters
    ADD CONSTRAINT campaign_letters_id_campaign_key UNIQUE (id, campaign);

--
-- Name: campaign_letters campaign_letters_id_campaign_org_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.campaign_letters
    ADD CONSTRAINT campaign_letters_id_campaign_org_id_key UNIQUE (id, campaign, org_id);

--
-- Name: campaign_letters campaign_letters_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.campaign_letters
    ADD CONSTRAINT campaign_letters_pkey PRIMARY KEY (id);

--
-- Name: campaigns campaigns_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.campaigns
    ADD CONSTRAINT campaigns_pkey PRIMARY KEY (slug, org_id);

--
-- Name: city_places city_places_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.city_places
    ADD CONSTRAINT city_places_pkey PRIMARY KEY (geonames_id, org_id);

--
-- Name: civicrm_contacts civicrm_contacts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.civicrm_contacts
    ADD CONSTRAINT civicrm_contacts_pkey PRIMARY KEY (contact_id, org_id);

--
-- Name: civicrm_erased civicrm_erased_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.civicrm_erased
    ADD CONSTRAINT civicrm_erased_pkey PRIMARY KEY (contact_id, org_id);

--
-- Name: civicrm_updates civicrm_updates_choice_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.civicrm_updates
    ADD CONSTRAINT civicrm_updates_choice_id_key UNIQUE (choice_id);

--
-- Name: civicrm_updates civicrm_updates_opt_out_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.civicrm_updates
    ADD CONSTRAINT civicrm_updates_opt_out_id_key UNIQUE (opt_out_id);

--
-- Name: civicrm_updates civicrm_updates_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.civicrm_updates
    ADD CONSTRAINT civicrm_updates_pkey PRIMARY KEY (id);

--
-- Name: conference_events conference_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conference_events
    ADD CONSTRAINT conference_events_pkey PRIMARY KEY (conference_id, luma_event_id);

--
-- Name: conference_signups conference_signups_entry_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conference_signups
    ADD CONSTRAINT conference_signups_entry_id_key UNIQUE (entry_id);

--
-- Name: conference_signups conference_signups_nights_link_hash_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conference_signups
    ADD CONSTRAINT conference_signups_nights_link_hash_key UNIQUE (nights_link_hash);

--
-- Name: conference_signups conference_signups_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conference_signups
    ADD CONSTRAINT conference_signups_pkey PRIMARY KEY (id);

--
-- Name: conferences conferences_id_org_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conferences
    ADD CONSTRAINT conferences_id_org_id_key UNIQUE (id, org_id);

--
-- Name: conferences conferences_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conferences
    ADD CONSTRAINT conferences_pkey PRIMARY KEY (id);

--
-- Name: conferences conferences_slug_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conferences
    ADD CONSTRAINT conferences_slug_key UNIQUE (slug, org_id);

--
-- Name: deals_with deals_with_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.deals_with
    ADD CONSTRAINT deals_with_pkey PRIMARY KEY (email, part, org_id);

--
-- Name: email_blocks email_blocks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.email_blocks
    ADD CONSTRAINT email_blocks_pkey PRIMARY KEY (address, org_id);

--
-- Name: email_erased email_erased_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.email_erased
    ADD CONSTRAINT email_erased_pkey PRIMARY KEY (email_hash, org_id);

--
-- Name: email_problems email_problems_id_org_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.email_problems
    ADD CONSTRAINT email_problems_id_org_id_key UNIQUE (id, org_id);

--
-- Name: email_problems email_problems_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.email_problems
    ADD CONSTRAINT email_problems_pkey PRIMARY KEY (id);

--
-- Name: email_sends email_sends_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.email_sends
    ADD CONSTRAINT email_sends_pkey PRIMARY KEY (send_id);

--
-- Name: errors_seen errors_seen_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.errors_seen
    ADD CONSTRAINT errors_seen_key_key UNIQUE NULLS NOT DISTINCT (key, org_id);

--
-- Name: errors_seen errors_seen_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.errors_seen
    ADD CONSTRAINT errors_seen_pkey PRIMARY KEY (id);

--
-- Name: event_docs event_docs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_docs
    ADD CONSTRAINT event_docs_pkey PRIMARY KEY (event_id, org_id);

--
-- Name: event_owners event_owners_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_owners
    ADD CONSTRAINT event_owners_pkey PRIMARY KEY (event_id, org_id);

--
-- Name: form_entries form_entries_id_org_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.form_entries
    ADD CONSTRAINT form_entries_id_org_id_key UNIQUE (id, org_id);

--
-- Name: form_entries form_entries_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.form_entries
    ADD CONSTRAINT form_entries_pkey PRIMARY KEY (id);

--
-- Name: form_entry_luma form_entry_luma_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.form_entry_luma
    ADD CONSTRAINT form_entry_luma_pkey PRIMARY KEY (entry_id, event_id);

--
-- Name: forms forms_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.forms
    ADD CONSTRAINT forms_pkey PRIMARY KEY (form, org_id);

--
-- Name: gmail_connections gmail_connections_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gmail_connections
    ADD CONSTRAINT gmail_connections_email_key UNIQUE (email);

--
-- Name: gmail_connections gmail_connections_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gmail_connections
    ADD CONSTRAINT gmail_connections_pkey PRIMARY KEY (email, org_id);

--
-- Name: import_runs import_runs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.import_runs
    ADD CONSTRAINT import_runs_pkey PRIMARY KEY (id);

--
-- Name: job_presses job_presses_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.job_presses
    ADD CONSTRAINT job_presses_pkey PRIMARY KEY (job, org_id);

--
-- Name: letter_answers letter_answers_draft_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letter_answers
    ADD CONSTRAINT letter_answers_draft_id_key UNIQUE (draft_id, org_id);

--
-- Name: letter_answers letter_answers_kept_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letter_answers
    ADD CONSTRAINT letter_answers_kept_id_key UNIQUE (kept_id);

--
-- Name: letter_answers letter_answers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letter_answers
    ADD CONSTRAINT letter_answers_pkey PRIMARY KEY (id);

--
-- Name: letter_events letter_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letter_events
    ADD CONSTRAINT letter_events_pkey PRIMARY KEY (id);

--
-- Name: letter_relays letter_relays_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letter_relays
    ADD CONSTRAINT letter_relays_pkey PRIMARY KEY (id);

--
-- Name: letter_relays letter_relays_reply_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letter_relays
    ADD CONSTRAINT letter_relays_reply_id_key UNIQUE (reply_id);

--
-- Name: letter_replies letter_replies_account_gmail_message_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letter_replies
    ADD CONSTRAINT letter_replies_account_gmail_message_id_key UNIQUE (account, gmail_message_id, org_id);

--
-- Name: letter_replies letter_replies_blob_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letter_replies
    ADD CONSTRAINT letter_replies_blob_key_key UNIQUE (blob_key);

--
-- Name: letter_replies letter_replies_id_org_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letter_replies
    ADD CONSTRAINT letter_replies_id_org_id_key UNIQUE (id, org_id);

--
-- Name: letter_replies letter_replies_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letter_replies
    ADD CONSTRAINT letter_replies_pkey PRIMARY KEY (id);

--
-- Name: letters_from_pauseai letters_from_pauseai_airtable_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letters_from_pauseai
    ADD CONSTRAINT letters_from_pauseai_airtable_id_key UNIQUE (airtable_id, org_id);

--
-- Name: letters_from_pauseai letters_from_pauseai_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letters_from_pauseai
    ADD CONSTRAINT letters_from_pauseai_pkey PRIMARY KEY (id);

--
-- Name: letters_from_supporters letters_from_supporters_airtable_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letters_from_supporters
    ADD CONSTRAINT letters_from_supporters_airtable_id_key UNIQUE (airtable_id, org_id);

--
-- Name: letters_from_supporters letters_from_supporters_entry_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letters_from_supporters
    ADD CONSTRAINT letters_from_supporters_entry_id_key UNIQUE (entry_id);

--
-- Name: letters_from_supporters letters_from_supporters_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letters_from_supporters
    ADD CONSTRAINT letters_from_supporters_pkey PRIMARY KEY (id);

--
-- Name: letters_from_supporters letters_from_supporters_postmark_mailbox_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letters_from_supporters
    ADD CONSTRAINT letters_from_supporters_postmark_mailbox_key UNIQUE (postmark_mailbox);

--
-- Name: letters letters_id_kind_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letters
    ADD CONSTRAINT letters_id_kind_key UNIQUE (id, kind);

--
-- Name: letters letters_id_kind_org_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letters
    ADD CONSTRAINT letters_id_kind_org_id_key UNIQUE (id, kind, org_id);

--
-- Name: letters letters_id_org_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letters
    ADD CONSTRAINT letters_id_org_id_key UNIQUE (id, org_id);

--
-- Name: letters letters_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letters
    ADD CONSTRAINT letters_pkey PRIMARY KEY (id);

--
-- Name: luma_erased luma_erased_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.luma_erased
    ADD CONSTRAINT luma_erased_pkey PRIMARY KEY (user_id, org_id);

--
-- Name: luma_event_hosts luma_event_hosts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.luma_event_hosts
    ADD CONSTRAINT luma_event_hosts_pkey PRIMARY KEY (event_id, user_id, org_id);

--
-- Name: luma_events luma_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.luma_events
    ADD CONSTRAINT luma_events_pkey PRIMARY KEY (id, org_id);

--
-- Name: luma_guests luma_guests_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.luma_guests
    ADD CONSTRAINT luma_guests_pkey PRIMARY KEY (id, org_id);

--
-- Name: luma_import_state luma_import_state_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.luma_import_state
    ADD CONSTRAINT luma_import_state_pkey PRIMARY KEY (list, org_id);

--
-- Name: luma_people luma_people_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.luma_people
    ADD CONSTRAINT luma_people_pkey PRIMARY KEY (user_id, org_id);

--
-- Name: mailing_attachments mailing_attachments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mailing_attachments
    ADD CONSTRAINT mailing_attachments_pkey PRIMARY KEY (id);

--
-- Name: mailings mailings_airtable_field_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mailings
    ADD CONSTRAINT mailings_airtable_field_key UNIQUE (airtable_field, org_id);

--
-- Name: mailings mailings_id_org_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mailings
    ADD CONSTRAINT mailings_id_org_id_key UNIQUE (id, org_id);

--
-- Name: mailings mailings_old_letters_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mailings
    ADD CONSTRAINT mailings_old_letters_key_key UNIQUE (old_letters_key, org_id);

--
-- Name: mailings mailings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mailings
    ADD CONSTRAINT mailings_pkey PRIMARY KEY (id);

--
-- Name: named_places named_places_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.named_places
    ADD CONSTRAINT named_places_pkey PRIMARY KEY (name, org_id);

--
-- Name: not_emailed not_emailed_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.not_emailed
    ADD CONSTRAINT not_emailed_pkey PRIMARY KEY (email, part, org_id);

--
-- Name: notable_people notable_people_airtable_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notable_people
    ADD CONSTRAINT notable_people_airtable_id_key UNIQUE (airtable_id, org_id);

--
-- Name: notable_people notable_people_id_kind_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notable_people
    ADD CONSTRAINT notable_people_id_kind_key UNIQUE (id, kind);

--
-- Name: notable_people notable_people_id_kind_org_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notable_people
    ADD CONSTRAINT notable_people_id_kind_org_id_key UNIQUE (id, kind, org_id);

--
-- Name: notable_people notable_people_id_org_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notable_people
    ADD CONSTRAINT notable_people_id_org_id_key UNIQUE (id, org_id);

--
-- Name: notable_people notable_people_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notable_people
    ADD CONSTRAINT notable_people_pkey PRIMARY KEY (id);

--
-- Name: notes notes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notes
    ADD CONSTRAINT notes_pkey PRIMARY KEY (id);

--
-- Name: notification_sends notification_sends_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notification_sends
    ADD CONSTRAINT notification_sends_pkey PRIMARY KEY (notification_id, channel, recipient);

--
-- Name: notifications notifications_id_org_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_id_org_id_key UNIQUE (id, org_id);

--
-- Name: notifications notifications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_pkey PRIMARY KEY (id);

--
-- Name: one_off_erased one_off_erased_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.one_off_erased
    ADD CONSTRAINT one_off_erased_pkey PRIMARY KEY (account, gmail_message_id, org_id);

--
-- Name: one_off_messages one_off_messages_account_gmail_message_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.one_off_messages
    ADD CONSTRAINT one_off_messages_account_gmail_message_id_key UNIQUE (account, gmail_message_id, org_id);

--
-- Name: one_off_messages one_off_messages_blob_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.one_off_messages
    ADD CONSTRAINT one_off_messages_blob_key_key UNIQUE (blob_key);

--
-- Name: one_off_messages one_off_messages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.one_off_messages
    ADD CONSTRAINT one_off_messages_pkey PRIMARY KEY (id);

--
-- Name: one_off_thread_people one_off_thread_people_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.one_off_thread_people
    ADD CONSTRAINT one_off_thread_people_pkey PRIMARY KEY (thread_id, notable_person_id);

--
-- Name: one_off_threads one_off_threads_id_org_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.one_off_threads
    ADD CONSTRAINT one_off_threads_id_org_id_key UNIQUE (id, org_id);

--
-- Name: one_off_threads one_off_threads_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.one_off_threads
    ADD CONSTRAINT one_off_threads_pkey PRIMARY KEY (id);

--
-- Name: open_letter_requests open_letter_requests_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.open_letter_requests
    ADD CONSTRAINT open_letter_requests_pkey PRIMARY KEY (token_hash);

--
-- Name: open_letter_signatures open_letter_signatures_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.open_letter_signatures
    ADD CONSTRAINT open_letter_signatures_pkey PRIMARY KEY (entry_id);

--
-- Name: opt_outs opt_outs_id_org_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.opt_outs
    ADD CONSTRAINT opt_outs_id_org_id_key UNIQUE (id, org_id);

--
-- Name: opt_outs opt_outs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.opt_outs
    ADD CONSTRAINT opt_outs_pkey PRIMARY KEY (id);

--
-- Name: opt_outs opt_outs_source_source_ref_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.opt_outs
    ADD CONSTRAINT opt_outs_source_source_ref_key UNIQUE (source, source_ref, org_id);

--
-- Name: organisation_keys organisation_keys_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organisation_keys
    ADD CONSTRAINT organisation_keys_pkey PRIMARY KEY (org_id, service);

--
-- Name: organisations organisations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organisations
    ADD CONSTRAINT organisations_pkey PRIMARY KEY (id);

--
-- Name: politician_addresses politician_addresses_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.politician_addresses
    ADD CONSTRAINT politician_addresses_pkey PRIMARY KEY (address, notable_person_id, source);

--
-- Name: politician_domains politician_domains_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.politician_domains
    ADD CONSTRAINT politician_domains_pkey PRIMARY KEY (domain, org_id);

--
-- Name: politicians politicians_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.politicians
    ADD CONSTRAINT politicians_pkey PRIMARY KEY (id);

--
-- Name: politicians politicians_test_postcode_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.politicians
    ADD CONSTRAINT politicians_test_postcode_key UNIQUE (test_postcode, org_id);

--
-- Name: postcode_places postcode_places_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.postcode_places
    ADD CONSTRAINT postcode_places_pkey PRIMARY KEY (postcode, org_id);

--
-- Name: preference_choices preference_choices_id_org_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.preference_choices
    ADD CONSTRAINT preference_choices_id_org_id_key UNIQUE (id, org_id);

--
-- Name: preference_choices preference_choices_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.preference_choices
    ADD CONSTRAINT preference_choices_pkey PRIMARY KEY (id);

--
-- Name: preference_links preference_links_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.preference_links
    ADD CONSTRAINT preference_links_pkey PRIMARY KEY (token_hash);

--
-- Name: press_coverage press_coverage_id_org_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.press_coverage
    ADD CONSTRAINT press_coverage_id_org_id_key UNIQUE (id, org_id);

--
-- Name: press_coverage press_coverage_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.press_coverage
    ADD CONSTRAINT press_coverage_pkey PRIMARY KEY (id);

--
-- Name: press_finds press_finds_coverage_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.press_finds
    ADD CONSTRAINT press_finds_coverage_id_key UNIQUE (coverage_id);

--
-- Name: press_finds press_finds_google_link_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.press_finds
    ADD CONSTRAINT press_finds_google_link_key UNIQUE (google_link, org_id);

--
-- Name: press_finds press_finds_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.press_finds
    ADD CONSTRAINT press_finds_pkey PRIMARY KEY (id);

--
-- Name: press_outlets press_outlets_id_org_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.press_outlets
    ADD CONSTRAINT press_outlets_id_org_id_key UNIQUE (id, org_id);

--
-- Name: press_outlets press_outlets_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.press_outlets
    ADD CONSTRAINT press_outlets_name_key UNIQUE (name, org_id);

--
-- Name: press_outlets press_outlets_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.press_outlets
    ADD CONSTRAINT press_outlets_pkey PRIMARY KEY (id);

--
-- Name: press_search press_search_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.press_search
    ADD CONSTRAINT press_search_pkey PRIMARY KEY (one, org_id);

--
-- Name: press_sources press_sources_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.press_sources
    ADD CONSTRAINT press_sources_pkey PRIMARY KEY (site, org_id);

--
-- Name: proxies proxies_id_org_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.proxies
    ADD CONSTRAINT proxies_id_org_id_key UNIQUE (id, org_id);

--
-- Name: proxies proxies_notable_person_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.proxies
    ADD CONSTRAINT proxies_notable_person_id_key UNIQUE (notable_person_id);

--
-- Name: proxies proxies_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.proxies
    ADD CONSTRAINT proxies_pkey PRIMARY KEY (id);

--
-- Name: proxies proxies_supporter_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.proxies
    ADD CONSTRAINT proxies_supporter_email_key UNIQUE (supporter_email, org_id);

--
-- Name: proxies proxies_tag_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.proxies
    ADD CONSTRAINT proxies_tag_key UNIQUE (tag, org_id);

--
-- Name: saved_filters saved_filters_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.saved_filters
    ADD CONSTRAINT saved_filters_pkey PRIMARY KEY (id);

--
-- Name: send_events send_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.send_events
    ADD CONSTRAINT send_events_pkey PRIMARY KEY (id);

--
-- Name: sends sends_id_org_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sends
    ADD CONSTRAINT sends_id_org_id_key UNIQUE (id, org_id);

--
-- Name: sends sends_id_provider_org_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sends
    ADD CONSTRAINT sends_id_provider_org_id_key UNIQUE (id, provider, org_id);

--
-- Name: sends sends_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sends
    ADD CONSTRAINT sends_pkey PRIMARY KEY (id);

--
-- Name: signup_upload_entries signup_upload_entries_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.signup_upload_entries
    ADD CONSTRAINT signup_upload_entries_pkey PRIMARY KEY (entry_id);

--
-- Name: signup_uploads signup_uploads_id_org_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.signup_uploads
    ADD CONSTRAINT signup_uploads_id_org_id_key UNIQUE (id, org_id);

--
-- Name: signup_uploads signup_uploads_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.signup_uploads
    ADD CONSTRAINT signup_uploads_pkey PRIMARY KEY (id);

--
-- Name: staff_accounts staff_accounts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.staff_accounts
    ADD CONSTRAINT staff_accounts_pkey PRIMARY KEY (email);

--
-- Name: staff_nav_seen staff_nav_seen_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.staff_nav_seen
    ADD CONSTRAINT staff_nav_seen_pkey PRIMARY KEY (email, page, org_id);

--
-- Name: staff_permissions staff_permissions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.staff_permissions
    ADD CONSTRAINT staff_permissions_pkey PRIMARY KEY (email, org_id);

--
-- Name: staff_sessions staff_sessions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.staff_sessions
    ADD CONSTRAINT staff_sessions_pkey PRIMARY KEY (token_hash);

--
-- Name: supporter_links supporter_links_civicrm_contact_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.supporter_links
    ADD CONSTRAINT supporter_links_civicrm_contact_id_key UNIQUE (civicrm_contact_id, org_id);

--
-- Name: supporter_links supporter_links_form_entry_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.supporter_links
    ADD CONSTRAINT supporter_links_form_entry_id_key UNIQUE (form_entry_id);

--
-- Name: supporter_links supporter_links_luma_user_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.supporter_links
    ADD CONSTRAINT supporter_links_luma_user_id_key UNIQUE (luma_user_id, org_id);

--
-- Name: supporter_links supporter_links_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.supporter_links
    ADD CONSTRAINT supporter_links_pkey PRIMARY KEY (id);

--
-- Name: supporter_merges supporter_merges_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.supporter_merges
    ADD CONSTRAINT supporter_merges_pkey PRIMARY KEY (from_id);

--
-- Name: supporters supporters_id_org_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.supporters
    ADD CONSTRAINT supporters_id_org_id_key UNIQUE (id, org_id);

--
-- Name: supporters supporters_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.supporters
    ADD CONSTRAINT supporters_pkey PRIMARY KEY (id);

--
-- Name: text_pictures text_pictures_id_org_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.text_pictures
    ADD CONSTRAINT text_pictures_id_org_id_key UNIQUE (id, org_id);

--
-- Name: text_pictures text_pictures_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.text_pictures
    ADD CONSTRAINT text_pictures_pkey PRIMARY KEY (id);

--
-- Name: unmatched_mail unmatched_mail_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.unmatched_mail
    ADD CONSTRAINT unmatched_mail_pkey PRIMARY KEY (account, gmail_message_id, org_id);

--
-- Name: unreachable_numbers unreachable_numbers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.unreachable_numbers
    ADD CONSTRAINT unreachable_numbers_pkey PRIMARY KEY (provider, number, org_id);

--
-- Name: waiting_room waiting_room_entry_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.waiting_room
    ADD CONSTRAINT waiting_room_entry_id_key UNIQUE (entry_id);

--
-- Name: waiting_room waiting_room_id_org_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.waiting_room
    ADD CONSTRAINT waiting_room_id_org_id_key UNIQUE (id, org_id);

--
-- Name: waiting_room_links waiting_room_links_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.waiting_room_links
    ADD CONSTRAINT waiting_room_links_pkey PRIMARY KEY (id);

--
-- Name: waiting_room_messages waiting_room_messages_id_org_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.waiting_room_messages
    ADD CONSTRAINT waiting_room_messages_id_org_id_key UNIQUE (id, org_id);

--
-- Name: waiting_room_messages waiting_room_messages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.waiting_room_messages
    ADD CONSTRAINT waiting_room_messages_pkey PRIMARY KEY (id);

--
-- Name: waiting_room_messages waiting_room_messages_provider_message_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.waiting_room_messages
    ADD CONSTRAINT waiting_room_messages_provider_message_id_key UNIQUE (provider_message_id, org_id);

--
-- Name: waiting_room waiting_room_number_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.waiting_room
    ADD CONSTRAINT waiting_room_number_key UNIQUE (number, org_id);

--
-- Name: waiting_room waiting_room_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.waiting_room
    ADD CONSTRAINT waiting_room_pkey PRIMARY KEY (id);

--
-- Name: watchers watchers_watched_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.watchers
    ADD CONSTRAINT watchers_watched_email_key UNIQUE NULLS NOT DISTINCT (mailing_id, campaign_slug, conference_id, email, org_id);

--
-- Name: whatsapp_erased whatsapp_erased_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.whatsapp_erased
    ADD CONSTRAINT whatsapp_erased_pkey PRIMARY KEY (number_hash, org_id);

--
-- Name: whatsapp_template_variants whatsapp_template_variants_id_org_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.whatsapp_template_variants
    ADD CONSTRAINT whatsapp_template_variants_id_org_id_key UNIQUE (id, org_id);

--
-- Name: whatsapp_template_variants whatsapp_template_variants_meta_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.whatsapp_template_variants
    ADD CONSTRAINT whatsapp_template_variants_meta_id_key UNIQUE (meta_id, org_id);

--
-- Name: whatsapp_template_variants whatsapp_template_variants_meta_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.whatsapp_template_variants
    ADD CONSTRAINT whatsapp_template_variants_meta_name_key UNIQUE (meta_name, org_id);

--
-- Name: whatsapp_template_variants whatsapp_template_variants_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.whatsapp_template_variants
    ADD CONSTRAINT whatsapp_template_variants_pkey PRIMARY KEY (id);

--
-- Name: whatsapp_templates whatsapp_templates_id_org_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.whatsapp_templates
    ADD CONSTRAINT whatsapp_templates_id_org_id_key UNIQUE (id, org_id);

--
-- Name: whatsapp_templates whatsapp_templates_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.whatsapp_templates
    ADD CONSTRAINT whatsapp_templates_pkey PRIMARY KEY (id);

--
-- Name: ask_statuses_ask; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ask_statuses_ask ON public.ask_statuses USING btree (ask, status);

--
-- Name: audit_log_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX audit_log_at ON public.audit_log USING btree (at DESC);

--
-- Name: audit_log_email_address; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX audit_log_email_address ON public.audit_log USING btree (email_address) WHERE (email_address IS NOT NULL);

--
-- Name: audit_log_politician; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX audit_log_politician ON public.audit_log USING btree (politician_id) WHERE (politician_id IS NOT NULL);

--
-- Name: broadcast_answers_gmail_message; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX broadcast_answers_gmail_message ON public.broadcast_answers USING btree (gmail_message_id, org_id) WHERE (gmail_message_id IS NOT NULL);

--
-- Name: broadcast_answers_reply; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX broadcast_answers_reply ON public.broadcast_answers USING btree (reply_id);

--
-- Name: broadcast_answers_rfc; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX broadcast_answers_rfc ON public.broadcast_answers USING btree (rfc_message_id);

--
-- Name: broadcast_message_events_message; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX broadcast_message_events_message ON public.broadcast_message_events USING btree (message_id, at);

--
-- Name: broadcast_messages_once_an_address; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX broadcast_messages_once_an_address ON public.broadcast_messages USING btree (mailing_id, address) WHERE (address IS NOT NULL);

--
-- Name: broadcast_messages_supporter; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX broadcast_messages_supporter ON public.broadcast_messages USING btree (supporter_id);

--
-- Name: broadcast_replies_message; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX broadcast_replies_message ON public.broadcast_replies USING btree (message_id);

--
-- Name: broadcast_replies_reaction_to; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX broadcast_replies_reaction_to ON public.broadcast_replies USING btree (reaction_to) WHERE (reaction_to IS NOT NULL);

--
-- Name: broadcast_replies_waiting; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX broadcast_replies_waiting ON public.broadcast_replies USING btree (received_at) WHERE ((outcome IS NULL) AND (NOT automatic));

--
-- Name: campaign_letters_one_draft; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX campaign_letters_one_draft ON public.campaign_letters USING btree (campaign, org_id) WHERE (published_at IS NULL);

--
-- Name: civicrm_contacts_airtable_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX civicrm_contacts_airtable_id ON public.civicrm_contacts USING btree (airtable_id);

--
-- Name: civicrm_contacts_email; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX civicrm_contacts_email ON public.civicrm_contacts USING btree (email);

--
-- Name: civicrm_contacts_phone; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX civicrm_contacts_phone ON public.civicrm_contacts USING btree (phone);

--
-- Name: civicrm_updates_email; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX civicrm_updates_email ON public.civicrm_updates USING btree (email);

--
-- Name: civicrm_updates_phone_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX civicrm_updates_phone_index ON public.civicrm_updates USING btree (phone);

--
-- Name: civicrm_updates_unanswered; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX civicrm_updates_unanswered ON public.civicrm_updates USING btree (id) WHERE (status IS NULL);

--
-- Name: conference_signups_conference; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX conference_signups_conference ON public.conference_signups USING btree (conference_id);

--
-- Name: email_problems_address; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX email_problems_address ON public.email_problems USING btree (address, at DESC);

--
-- Name: email_problems_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX email_problems_at ON public.email_problems USING btree (at DESC, id DESC);

--
-- Name: email_problems_gmail; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX email_problems_gmail ON public.email_problems USING btree (gmail_message_id, address, org_id) WHERE (gmail_message_id IS NOT NULL);

--
-- Name: email_sends_imported_thread; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX email_sends_imported_thread ON public.email_sends USING btree (sender, gmail_thread_id) WHERE imported;

--
-- Name: email_sends_rfc_message_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX email_sends_rfc_message_id ON public.email_sends USING btree (rfc_message_id) WHERE (rfc_message_id IS NOT NULL);

--
-- Name: email_sends_sender; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX email_sends_sender ON public.email_sends USING btree (sender) WHERE (sender IS NOT NULL);

--
-- Name: errors_seen_last_seen; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX errors_seen_last_seen ON public.errors_seen USING btree (last_seen DESC, id DESC);

--
-- Name: event_owners_owner; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX event_owners_owner ON public.event_owners USING btree (owner);

--
-- Name: form_entries_email; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX form_entries_email ON public.form_entries USING btree (email_lower);

--
-- Name: form_entries_phone; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX form_entries_phone ON public.form_entries USING btree (phone);

--
-- Name: import_runs_job_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX import_runs_job_at ON public.import_runs USING btree (job, at DESC, id DESC);

--
-- Name: letter_answers_reply; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX letter_answers_reply ON public.letter_answers USING btree (reply_id);

--
-- Name: letter_events_letter_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX letter_events_letter_id ON public.letter_events USING btree (letter_id, at);

--
-- Name: letter_relays_letter; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX letter_relays_letter ON public.letter_relays USING btree (letter_id, created_at);

--
-- Name: letter_relays_waiting; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX letter_relays_waiting ON public.letter_relays USING btree (created_at) WHERE (status = 'queued'::text);

--
-- Name: letter_replies_letter; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX letter_replies_letter ON public.letter_replies USING btree (letter_id, at);

--
-- Name: letters_from_pauseai_mailing; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX letters_from_pauseai_mailing ON public.letters_from_pauseai USING btree (mailing_id);

--
-- Name: letters_from_supporters_proxy; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX letters_from_supporters_proxy ON public.letters_from_supporters USING btree (proxy_id);

--
-- Name: letters_notable_person; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX letters_notable_person ON public.letters USING btree (notable_person_id);

--
-- Name: luma_event_hosts_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX luma_event_hosts_user ON public.luma_event_hosts USING btree (user_id);

--
-- Name: luma_events_start; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX luma_events_start ON public.luma_events USING btree (start_at DESC);

--
-- Name: luma_guests_event; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX luma_guests_event ON public.luma_guests USING btree (event_id);

--
-- Name: luma_guests_phone; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX luma_guests_phone ON public.luma_guests USING btree (phone);

--
-- Name: luma_guests_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX luma_guests_user ON public.luma_guests USING btree (user_id, registered_at);

--
-- Name: luma_people_email; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX luma_people_email ON public.luma_people USING btree (email);

--
-- Name: mailing_attachments_mailing; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX mailing_attachments_mailing ON public.mailing_attachments USING btree (mailing_id);

--
-- Name: mailings_drafts; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX mailings_drafts ON public.mailings USING btree (opened_at) WHERE (state = 'draft'::text);

--
-- Name: mailings_template; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX mailings_template ON public.mailings USING btree (template_id) WHERE (template_id IS NOT NULL);

--
-- Name: notable_people_email; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX notable_people_email ON public.notable_people USING btree (email_lower);

--
-- Name: notes_notable_person; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX notes_notable_person ON public.notes USING btree (notable_person_id) WHERE (notable_person_id IS NOT NULL);

--
-- Name: notes_supporter; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX notes_supporter ON public.notes USING btree (supporter_id) WHERE (supporter_id IS NOT NULL);

--
-- Name: notifications_blocked_address; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX notifications_blocked_address ON public.notifications USING btree (blocked_address) WHERE (blocked_address IS NOT NULL);

--
-- Name: notifications_campaign; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX notifications_campaign ON public.notifications USING btree (campaign_slug) WHERE (campaign_slug IS NOT NULL);

--
-- Name: notifications_conference; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX notifications_conference ON public.notifications USING btree (conference_id) WHERE (conference_id IS NOT NULL);

--
-- Name: notifications_ended_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX notifications_ended_by ON public.notifications USING btree (ended_by) WHERE (ended_by IS NOT NULL);

--
-- Name: notifications_error; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX notifications_error ON public.notifications USING btree (error_id) WHERE (error_id IS NOT NULL);

--
-- Name: notifications_gmail_account; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX notifications_gmail_account ON public.notifications USING btree (gmail_account) WHERE (gmail_account IS NOT NULL);

--
-- Name: notifications_luma_event; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX notifications_luma_event ON public.notifications USING btree (luma_event_id) WHERE (luma_event_id IS NOT NULL);

--
-- Name: notifications_mailing; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX notifications_mailing ON public.notifications USING btree (mailing_id) WHERE (mailing_id IS NOT NULL);

--
-- Name: notifications_open; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX notifications_open ON public.notifications USING btree (kind, blocked_address, mailing_id, luma_event_id, gmail_account, template_id, error_id, campaign_slug, conference_id, ((facts ->> 'job'::text)), org_id) NULLS NOT DISTINCT WHERE (ended_at IS NULL);

--
-- Name: notifications_template; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX notifications_template ON public.notifications USING btree (template_id) WHERE (template_id IS NOT NULL);

--
-- Name: one_off_erased_rfc; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX one_off_erased_rfc ON public.one_off_erased USING btree (rfc_sha256);

--
-- Name: one_off_messages_gmail_thread; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX one_off_messages_gmail_thread ON public.one_off_messages USING btree (account, gmail_thread_id);

--
-- Name: one_off_messages_rfc; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX one_off_messages_rfc ON public.one_off_messages USING btree (rfc_message_id, org_id) WHERE (rfc_message_id IS NOT NULL);

--
-- Name: one_off_messages_thread; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX one_off_messages_thread ON public.one_off_messages USING btree (thread_id, at);

--
-- Name: one_off_messages_unquoted; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX one_off_messages_unquoted ON public.one_off_messages USING btree (id) WHERE (quoted_addresses IS NULL);

--
-- Name: one_off_thread_people_person; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX one_off_thread_people_person ON public.one_off_thread_people USING btree (notable_person_id);

--
-- Name: one_off_threads_latest; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX one_off_threads_latest ON public.one_off_threads USING btree (latest_at DESC, id DESC);

--
-- Name: open_letter_requests_email; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX open_letter_requests_email ON public.open_letter_requests USING btree (email);

--
-- Name: opt_outs_open; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX opt_outs_open ON public.opt_outs USING btree (way, address, list, org_id) WHERE (resubscribed_at IS NULL);

--
-- Name: politician_addresses_person; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX politician_addresses_person ON public.politician_addresses USING btree (notable_person_id);

--
-- Name: politician_domains_person; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX politician_domains_person ON public.politician_domains USING btree (notable_person_id);

--
-- Name: politicians_commons_constituency; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX politicians_commons_constituency ON public.politicians USING btree (constituency) WHERE (house = 'commons'::text);

--
-- Name: politicians_official_id_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX politicians_official_id_key ON public.politicians USING btree ((
CASE
    WHEN (house = ANY (ARRAY['commons'::text, 'lords'::text])) THEN 'parliament'::text
    ELSE house
END), official_id, org_id) WHERE (official_id IS NOT NULL);

--
-- Name: preference_choices_address; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX preference_choices_address ON public.preference_choices USING btree (address);

--
-- Name: preference_links_address; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX preference_links_address ON public.preference_links USING btree (address);

--
-- Name: press_finds_unread; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX press_finds_unread ON public.press_finds USING btree (found_at) WHERE (state = 'unread'::text);

--
-- Name: press_finds_url; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX press_finds_url ON public.press_finds USING btree (url) WHERE (url IS NOT NULL);

--
-- Name: send_events_send; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX send_events_send ON public.send_events USING btree (send_id, at);

--
-- Name: sends_address; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sends_address ON public.sends USING btree (address, at DESC);

--
-- Name: sends_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sends_at ON public.sends USING btree (at DESC, id DESC);

--
-- Name: sends_broadcast_answer; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sends_broadcast_answer ON public.sends USING btree (broadcast_answer_id) WHERE (broadcast_answer_id IS NOT NULL);

--
-- Name: sends_broadcast_message; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sends_broadcast_message ON public.sends USING btree (broadcast_message_id) WHERE (broadcast_message_id IS NOT NULL);

--
-- Name: sends_letter; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sends_letter ON public.sends USING btree (letter_id);

--
-- Name: sends_message_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sends_message_id ON public.sends USING btree (message_id);

--
-- Name: sends_waiting_room_message; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sends_waiting_room_message ON public.sends USING btree (waiting_room_message_id) WHERE (waiting_room_message_id IS NOT NULL);

--
-- Name: signup_upload_entries_upload; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX signup_upload_entries_upload ON public.signup_upload_entries USING btree (upload_id);

--
-- Name: staff_sessions_expires_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX staff_sessions_expires_at ON public.staff_sessions USING btree (expires_at);

--
-- Name: supporter_links_luma_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX supporter_links_luma_user ON public.supporter_links USING btree (luma_user_id) WHERE (luma_user_id IS NOT NULL);

--
-- Name: supporter_links_matched; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX supporter_links_matched ON public.supporter_links USING btree (matched_by, matched_value);

--
-- Name: supporter_links_supporter; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX supporter_links_supporter ON public.supporter_links USING btree (supporter_id);

--
-- Name: supporter_merges_into; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX supporter_merges_into ON public.supporter_merges USING btree (into_id);

--
-- Name: supporters_first_seen; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX supporters_first_seen ON public.supporters USING btree (first_seen_at);

--
-- Name: supporters_list_active; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX supporters_list_active ON public.supporters_list_all USING btree (org_id, last_active_at DESC NULLS LAST, id DESC);

--
-- Name: supporters_list_id; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX supporters_list_id ON public.supporters_list_all USING btree (id);

--
-- Name: unmatched_mail_waiting; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX unmatched_mail_waiting ON public.unmatched_mail USING btree (found_at) WHERE (reported_at IS NULL);

--
-- Name: waiting_room_messages_person; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX waiting_room_messages_person ON public.waiting_room_messages USING btree (person_id, id);

--
-- Name: watchers_campaign; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX watchers_campaign ON public.watchers USING btree (campaign_slug) WHERE (campaign_slug IS NOT NULL);

--
-- Name: watchers_conference; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX watchers_conference ON public.watchers USING btree (conference_id) WHERE (conference_id IS NOT NULL);

--
-- Name: watchers_email; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX watchers_email ON public.watchers USING btree (email);

--
-- Name: whatsapp_templates_conditional_variant; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX whatsapp_templates_conditional_variant ON public.whatsapp_templates USING btree (conditional_variant_id) WHERE (conditional_variant_id IS NOT NULL);

--
-- Name: whatsapp_templates_default_variant; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX whatsapp_templates_default_variant ON public.whatsapp_templates USING btree (default_variant_id);

--
-- Name: campaign_letters campaign_letters_published_fixed; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER campaign_letters_published_fixed BEFORE UPDATE ON public.campaign_letters FOR EACH ROW WHEN (((old.published_at IS NOT NULL) AND (((new.campaign IS DISTINCT FROM old.campaign) OR (new.subject IS DISTINCT FROM old.subject)) OR (new.body IS DISTINCT FROM old.body)))) EXECUTE FUNCTION public.campaign_letters_published_fixed();

--
-- Name: ask_kind_statuses ask_kind_statuses_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ask_kind_statuses
    ADD CONSTRAINT ask_kind_statuses_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: ask_statuses ask_statuses_ask_ask_kind_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ask_statuses
    ADD CONSTRAINT ask_statuses_ask_ask_kind_fkey FOREIGN KEY (ask, ask_kind, org_id) REFERENCES public.asks(slug, kind, org_id) ON UPDATE CASCADE;

--
-- Name: ask_statuses ask_statuses_ask_kind_status_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ask_statuses
    ADD CONSTRAINT ask_statuses_ask_kind_status_fkey FOREIGN KEY (ask_kind, status, org_id) REFERENCES public.ask_kind_statuses(kind, status, org_id);

--
-- Name: ask_statuses ask_statuses_notable_person_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ask_statuses
    ADD CONSTRAINT ask_statuses_notable_person_id_fkey FOREIGN KEY (notable_person_id, org_id) REFERENCES public.notable_people(id, org_id) ON DELETE CASCADE;

--
-- Name: ask_statuses ask_statuses_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ask_statuses
    ADD CONSTRAINT ask_statuses_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: asks asks_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.asks
    ADD CONSTRAINT asks_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: audit_log audit_log_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_log
    ADD CONSTRAINT audit_log_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: broadcast_answers broadcast_answers_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.broadcast_answers
    ADD CONSTRAINT broadcast_answers_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: broadcast_answers broadcast_answers_reply_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.broadcast_answers
    ADD CONSTRAINT broadcast_answers_reply_id_fkey FOREIGN KEY (reply_id, org_id) REFERENCES public.broadcast_replies(id, org_id) ON DELETE CASCADE;

--
-- Name: broadcast_headers broadcast_headers_mailing_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.broadcast_headers
    ADD CONSTRAINT broadcast_headers_mailing_id_fkey FOREIGN KEY (mailing_id, org_id) REFERENCES public.mailings(id, org_id) ON DELETE CASCADE;

--
-- Name: broadcast_headers broadcast_headers_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.broadcast_headers
    ADD CONSTRAINT broadcast_headers_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: broadcast_headers broadcast_headers_picture_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.broadcast_headers
    ADD CONSTRAINT broadcast_headers_picture_id_fkey FOREIGN KEY (picture_id, org_id) REFERENCES public.text_pictures(id, org_id) ON DELETE SET NULL (picture_id);

--
-- Name: broadcast_message_events broadcast_message_events_message_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.broadcast_message_events
    ADD CONSTRAINT broadcast_message_events_message_id_fkey FOREIGN KEY (message_id, org_id) REFERENCES public.broadcast_messages(id, org_id) ON DELETE CASCADE;

--
-- Name: broadcast_message_events broadcast_message_events_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.broadcast_message_events
    ADD CONSTRAINT broadcast_message_events_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: broadcast_messages broadcast_messages_mailing_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.broadcast_messages
    ADD CONSTRAINT broadcast_messages_mailing_id_fkey FOREIGN KEY (mailing_id, org_id) REFERENCES public.mailings(id, org_id) ON DELETE CASCADE;

--
-- Name: broadcast_messages broadcast_messages_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.broadcast_messages
    ADD CONSTRAINT broadcast_messages_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: broadcast_messages broadcast_messages_supporter_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.broadcast_messages
    ADD CONSTRAINT broadcast_messages_supporter_id_fkey FOREIGN KEY (supporter_id, org_id) REFERENCES public.supporters(id, org_id) ON DELETE SET NULL (supporter_id);

--
-- Name: broadcast_replies broadcast_replies_message_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.broadcast_replies
    ADD CONSTRAINT broadcast_replies_message_id_fkey FOREIGN KEY (message_id, org_id) REFERENCES public.broadcast_messages(id, org_id) ON DELETE CASCADE;

--
-- Name: broadcast_replies broadcast_replies_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.broadcast_replies
    ADD CONSTRAINT broadcast_replies_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: campaign_letters campaign_letters_campaign_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.campaign_letters
    ADD CONSTRAINT campaign_letters_campaign_fkey FOREIGN KEY (campaign, org_id) REFERENCES public.campaigns(slug, org_id) ON DELETE CASCADE;

--
-- Name: campaign_letters campaign_letters_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.campaign_letters
    ADD CONSTRAINT campaign_letters_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: campaigns campaigns_ask_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.campaigns
    ADD CONSTRAINT campaigns_ask_fkey FOREIGN KEY (ask, org_id) REFERENCES public.asks(slug, org_id);

--
-- Name: campaigns campaigns_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.campaigns
    ADD CONSTRAINT campaigns_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: city_places city_places_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.city_places
    ADD CONSTRAINT city_places_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: civicrm_contacts civicrm_contacts_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.civicrm_contacts
    ADD CONSTRAINT civicrm_contacts_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: civicrm_erased civicrm_erased_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.civicrm_erased
    ADD CONSTRAINT civicrm_erased_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: civicrm_updates civicrm_updates_choice_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.civicrm_updates
    ADD CONSTRAINT civicrm_updates_choice_id_fkey FOREIGN KEY (choice_id, org_id) REFERENCES public.preference_choices(id, org_id) ON DELETE CASCADE;

--
-- Name: civicrm_updates civicrm_updates_opt_out_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.civicrm_updates
    ADD CONSTRAINT civicrm_updates_opt_out_id_fkey FOREIGN KEY (opt_out_id, org_id) REFERENCES public.opt_outs(id, org_id) ON DELETE CASCADE;

--
-- Name: civicrm_updates civicrm_updates_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.civicrm_updates
    ADD CONSTRAINT civicrm_updates_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: conference_events conference_events_conference_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conference_events
    ADD CONSTRAINT conference_events_conference_id_fkey FOREIGN KEY (conference_id, org_id) REFERENCES public.conferences(id, org_id) ON DELETE CASCADE;

--
-- Name: conference_events conference_events_luma_event_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conference_events
    ADD CONSTRAINT conference_events_luma_event_id_fkey FOREIGN KEY (luma_event_id, org_id) REFERENCES public.luma_events(id, org_id) ON DELETE CASCADE;

--
-- Name: conference_events conference_events_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conference_events
    ADD CONSTRAINT conference_events_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: conference_signups conference_signups_conference_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conference_signups
    ADD CONSTRAINT conference_signups_conference_id_fkey FOREIGN KEY (conference_id, org_id) REFERENCES public.conferences(id, org_id) ON DELETE CASCADE;

--
-- Name: conference_signups conference_signups_entry_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conference_signups
    ADD CONSTRAINT conference_signups_entry_id_fkey FOREIGN KEY (entry_id, org_id) REFERENCES public.form_entries(id, org_id) ON DELETE CASCADE;

--
-- Name: conference_signups conference_signups_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conference_signups
    ADD CONSTRAINT conference_signups_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: conferences conferences_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conferences
    ADD CONSTRAINT conferences_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: deals_with deals_with_email_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.deals_with
    ADD CONSTRAINT deals_with_email_fkey FOREIGN KEY (email) REFERENCES public.staff_accounts(email) ON DELETE CASCADE;

--
-- Name: deals_with deals_with_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.deals_with
    ADD CONSTRAINT deals_with_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: email_blocks email_blocks_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.email_blocks
    ADD CONSTRAINT email_blocks_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: email_blocks email_blocks_problem_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.email_blocks
    ADD CONSTRAINT email_blocks_problem_id_fkey FOREIGN KEY (problem_id, org_id) REFERENCES public.email_problems(id, org_id);

--
-- Name: email_erased email_erased_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.email_erased
    ADD CONSTRAINT email_erased_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: email_problems email_problems_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.email_problems
    ADD CONSTRAINT email_problems_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: email_sends email_sends_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.email_sends
    ADD CONSTRAINT email_sends_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: email_sends email_sends_send_id_provider_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.email_sends
    ADD CONSTRAINT email_sends_send_id_provider_org_id_fkey FOREIGN KEY (send_id, provider, org_id) REFERENCES public.sends(id, provider, org_id) ON DELETE CASCADE;

--
-- Name: errors_seen errors_seen_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.errors_seen
    ADD CONSTRAINT errors_seen_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: event_docs event_docs_event_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_docs
    ADD CONSTRAINT event_docs_event_id_fkey FOREIGN KEY (event_id, org_id) REFERENCES public.luma_events(id, org_id) ON DELETE CASCADE;

--
-- Name: event_docs event_docs_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_docs
    ADD CONSTRAINT event_docs_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: event_owners event_owners_event_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_owners
    ADD CONSTRAINT event_owners_event_id_fkey FOREIGN KEY (event_id, org_id) REFERENCES public.luma_events(id, org_id) ON DELETE CASCADE;

--
-- Name: event_owners event_owners_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_owners
    ADD CONSTRAINT event_owners_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: event_owners event_owners_owner_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_owners
    ADD CONSTRAINT event_owners_owner_fkey FOREIGN KEY (owner) REFERENCES public.staff_accounts(email) ON DELETE CASCADE;

--
-- Name: form_entries form_entries_form_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.form_entries
    ADD CONSTRAINT form_entries_form_fkey FOREIGN KEY (form, org_id) REFERENCES public.forms(form, org_id);

--
-- Name: form_entries form_entries_geonames_id_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.form_entries
    ADD CONSTRAINT form_entries_geonames_id_org_id_fkey FOREIGN KEY (geonames_id, org_id) REFERENCES public.city_places(geonames_id, org_id);

--
-- Name: form_entries form_entries_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.form_entries
    ADD CONSTRAINT form_entries_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: form_entry_luma form_entry_luma_entry_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.form_entry_luma
    ADD CONSTRAINT form_entry_luma_entry_id_fkey FOREIGN KEY (entry_id, org_id) REFERENCES public.form_entries(id, org_id) ON DELETE CASCADE;

--
-- Name: form_entry_luma form_entry_luma_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.form_entry_luma
    ADD CONSTRAINT form_entry_luma_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: forms forms_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.forms
    ADD CONSTRAINT forms_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: gmail_connections gmail_connections_email_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gmail_connections
    ADD CONSTRAINT gmail_connections_email_org_id_fkey FOREIGN KEY (email, org_id) REFERENCES public.staff_permissions(email, org_id) ON DELETE CASCADE;

--
-- Name: gmail_connections gmail_connections_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gmail_connections
    ADD CONSTRAINT gmail_connections_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: import_runs import_runs_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.import_runs
    ADD CONSTRAINT import_runs_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: job_presses job_presses_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.job_presses
    ADD CONSTRAINT job_presses_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: letter_answers letter_answers_kept_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letter_answers
    ADD CONSTRAINT letter_answers_kept_id_fkey FOREIGN KEY (kept_id, org_id) REFERENCES public.letter_replies(id, org_id) ON DELETE SET NULL (kept_id);

--
-- Name: letter_answers letter_answers_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letter_answers
    ADD CONSTRAINT letter_answers_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: letter_answers letter_answers_reply_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letter_answers
    ADD CONSTRAINT letter_answers_reply_id_fkey FOREIGN KEY (reply_id, org_id) REFERENCES public.letter_replies(id, org_id) ON DELETE CASCADE;

--
-- Name: letter_events letter_events_letter_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letter_events
    ADD CONSTRAINT letter_events_letter_id_fkey FOREIGN KEY (letter_id, org_id) REFERENCES public.letters(id, org_id) ON DELETE CASCADE;

--
-- Name: letter_events letter_events_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letter_events
    ADD CONSTRAINT letter_events_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: letter_relays letter_relays_letter_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letter_relays
    ADD CONSTRAINT letter_relays_letter_id_fkey FOREIGN KEY (letter_id, org_id) REFERENCES public.letters(id, org_id) ON DELETE CASCADE;

--
-- Name: letter_relays letter_relays_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letter_relays
    ADD CONSTRAINT letter_relays_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: letter_relays letter_relays_reply_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letter_relays
    ADD CONSTRAINT letter_relays_reply_id_fkey FOREIGN KEY (reply_id, org_id) REFERENCES public.letter_replies(id, org_id) ON DELETE CASCADE;

--
-- Name: letter_replies letter_replies_letter_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letter_replies
    ADD CONSTRAINT letter_replies_letter_id_fkey FOREIGN KEY (letter_id, org_id) REFERENCES public.letters(id, org_id) ON DELETE CASCADE;

--
-- Name: letter_replies letter_replies_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letter_replies
    ADD CONSTRAINT letter_replies_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: letters_from_pauseai letters_from_pauseai_id_kind_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letters_from_pauseai
    ADD CONSTRAINT letters_from_pauseai_id_kind_fkey FOREIGN KEY (id, kind, org_id) REFERENCES public.letters(id, kind, org_id) ON DELETE CASCADE;

--
-- Name: letters_from_pauseai letters_from_pauseai_mailing_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letters_from_pauseai
    ADD CONSTRAINT letters_from_pauseai_mailing_id_fkey FOREIGN KEY (mailing_id, org_id) REFERENCES public.mailings(id, org_id);

--
-- Name: letters_from_pauseai letters_from_pauseai_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letters_from_pauseai
    ADD CONSTRAINT letters_from_pauseai_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: letters_from_supporters letters_from_supporters_campaign_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letters_from_supporters
    ADD CONSTRAINT letters_from_supporters_campaign_fkey FOREIGN KEY (campaign, org_id) REFERENCES public.campaigns(slug, org_id);

--
-- Name: letters_from_supporters letters_from_supporters_campaign_letter_id_campaign_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letters_from_supporters
    ADD CONSTRAINT letters_from_supporters_campaign_letter_id_campaign_fkey FOREIGN KEY (campaign_letter_id, campaign, org_id) REFERENCES public.campaign_letters(id, campaign, org_id);

--
-- Name: letters_from_supporters letters_from_supporters_entry_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letters_from_supporters
    ADD CONSTRAINT letters_from_supporters_entry_id_fkey FOREIGN KEY (entry_id, org_id) REFERENCES public.form_entries(id, org_id);

--
-- Name: letters_from_supporters letters_from_supporters_letter_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letters_from_supporters
    ADD CONSTRAINT letters_from_supporters_letter_fkey FOREIGN KEY (id, kind, org_id) REFERENCES public.letters(id, kind, org_id) ON DELETE CASCADE;

--
-- Name: letters_from_supporters letters_from_supporters_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letters_from_supporters
    ADD CONSTRAINT letters_from_supporters_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: letters_from_supporters letters_from_supporters_proxy_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letters_from_supporters
    ADD CONSTRAINT letters_from_supporters_proxy_id_fkey FOREIGN KEY (proxy_id, org_id) REFERENCES public.proxies(id, org_id);

--
-- Name: letters letters_notable_person_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letters
    ADD CONSTRAINT letters_notable_person_id_fkey FOREIGN KEY (notable_person_id, org_id) REFERENCES public.notable_people(id, org_id);

--
-- Name: letters letters_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letters
    ADD CONSTRAINT letters_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: luma_erased luma_erased_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.luma_erased
    ADD CONSTRAINT luma_erased_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: luma_event_hosts luma_event_hosts_event_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.luma_event_hosts
    ADD CONSTRAINT luma_event_hosts_event_id_fkey FOREIGN KEY (event_id, org_id) REFERENCES public.luma_events(id, org_id) ON DELETE CASCADE;

--
-- Name: luma_event_hosts luma_event_hosts_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.luma_event_hosts
    ADD CONSTRAINT luma_event_hosts_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: luma_event_hosts luma_event_hosts_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.luma_event_hosts
    ADD CONSTRAINT luma_event_hosts_user_id_fkey FOREIGN KEY (user_id, org_id) REFERENCES public.luma_people(user_id, org_id) ON DELETE CASCADE;

--
-- Name: luma_events luma_events_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.luma_events
    ADD CONSTRAINT luma_events_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: luma_guests luma_guests_event_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.luma_guests
    ADD CONSTRAINT luma_guests_event_id_fkey FOREIGN KEY (event_id, org_id) REFERENCES public.luma_events(id, org_id) ON DELETE CASCADE;

--
-- Name: luma_guests luma_guests_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.luma_guests
    ADD CONSTRAINT luma_guests_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: luma_guests luma_guests_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.luma_guests
    ADD CONSTRAINT luma_guests_user_id_fkey FOREIGN KEY (user_id, org_id) REFERENCES public.luma_people(user_id, org_id) ON DELETE CASCADE;

--
-- Name: luma_import_state luma_import_state_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.luma_import_state
    ADD CONSTRAINT luma_import_state_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: luma_people luma_people_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.luma_people
    ADD CONSTRAINT luma_people_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: mailing_attachments mailing_attachments_mailing_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mailing_attachments
    ADD CONSTRAINT mailing_attachments_mailing_id_fkey FOREIGN KEY (mailing_id, org_id) REFERENCES public.mailings(id, org_id) ON DELETE CASCADE;

--
-- Name: mailing_attachments mailing_attachments_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mailing_attachments
    ADD CONSTRAINT mailing_attachments_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: mailings mailings_ask_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mailings
    ADD CONSTRAINT mailings_ask_fkey FOREIGN KEY (ask, org_id) REFERENCES public.asks(slug, org_id);

--
-- Name: mailings mailings_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mailings
    ADD CONSTRAINT mailings_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: mailings mailings_template_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mailings
    ADD CONSTRAINT mailings_template_id_fkey FOREIGN KEY (template_id, org_id) REFERENCES public.whatsapp_templates(id, org_id);

--
-- Name: named_places named_places_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.named_places
    ADD CONSTRAINT named_places_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: not_emailed not_emailed_email_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.not_emailed
    ADD CONSTRAINT not_emailed_email_fkey FOREIGN KEY (email) REFERENCES public.staff_accounts(email) ON DELETE CASCADE;

--
-- Name: not_emailed not_emailed_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.not_emailed
    ADD CONSTRAINT not_emailed_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: notable_people notable_people_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notable_people
    ADD CONSTRAINT notable_people_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: notes notes_notable_person_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notes
    ADD CONSTRAINT notes_notable_person_id_fkey FOREIGN KEY (notable_person_id, org_id) REFERENCES public.notable_people(id, org_id) ON DELETE CASCADE;

--
-- Name: notes notes_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notes
    ADD CONSTRAINT notes_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: notes notes_supporter_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notes
    ADD CONSTRAINT notes_supporter_id_fkey FOREIGN KEY (supporter_id, org_id) REFERENCES public.supporters(id, org_id) ON DELETE CASCADE;

--
-- Name: notification_sends notification_sends_notification_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notification_sends
    ADD CONSTRAINT notification_sends_notification_id_fkey FOREIGN KEY (notification_id, org_id) REFERENCES public.notifications(id, org_id) ON DELETE CASCADE;

--
-- Name: notification_sends notification_sends_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notification_sends
    ADD CONSTRAINT notification_sends_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: notifications notifications_blocked_address_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_blocked_address_fkey FOREIGN KEY (blocked_address, org_id) REFERENCES public.email_blocks(address, org_id) ON DELETE CASCADE;

--
-- Name: notifications notifications_campaign_slug_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_campaign_slug_fkey FOREIGN KEY (campaign_slug, org_id) REFERENCES public.campaigns(slug, org_id) ON DELETE CASCADE;

--
-- Name: notifications notifications_conference_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_conference_id_fkey FOREIGN KEY (conference_id, org_id) REFERENCES public.conferences(id, org_id) ON DELETE CASCADE;

--
-- Name: notifications notifications_ended_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_ended_by_fkey FOREIGN KEY (ended_by) REFERENCES public.staff_accounts(email) ON DELETE SET NULL;

--
-- Name: notifications notifications_error_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_error_id_fkey FOREIGN KEY (error_id) REFERENCES public.errors_seen(id) ON DELETE CASCADE;

--
-- Name: notifications notifications_gmail_account_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_gmail_account_org_id_fkey FOREIGN KEY (gmail_account, org_id) REFERENCES public.staff_permissions(email, org_id) ON DELETE CASCADE;

--
-- Name: notifications notifications_luma_event_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_luma_event_id_fkey FOREIGN KEY (luma_event_id, org_id) REFERENCES public.luma_events(id, org_id) ON DELETE CASCADE;

--
-- Name: notifications notifications_mailing_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_mailing_id_fkey FOREIGN KEY (mailing_id, org_id) REFERENCES public.mailings(id, org_id) ON DELETE CASCADE;

--
-- Name: notifications notifications_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: notifications notifications_template_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_template_id_fkey FOREIGN KEY (template_id, org_id) REFERENCES public.whatsapp_templates(id, org_id) ON DELETE CASCADE;

--
-- Name: one_off_erased one_off_erased_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.one_off_erased
    ADD CONSTRAINT one_off_erased_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: one_off_messages one_off_messages_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.one_off_messages
    ADD CONSTRAINT one_off_messages_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: one_off_messages one_off_messages_thread_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.one_off_messages
    ADD CONSTRAINT one_off_messages_thread_id_fkey FOREIGN KEY (thread_id, org_id) REFERENCES public.one_off_threads(id, org_id) ON DELETE CASCADE;

--
-- Name: one_off_thread_people one_off_thread_people_notable_person_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.one_off_thread_people
    ADD CONSTRAINT one_off_thread_people_notable_person_id_fkey FOREIGN KEY (notable_person_id, org_id) REFERENCES public.notable_people(id, org_id) ON DELETE CASCADE;

--
-- Name: one_off_thread_people one_off_thread_people_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.one_off_thread_people
    ADD CONSTRAINT one_off_thread_people_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: one_off_thread_people one_off_thread_people_thread_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.one_off_thread_people
    ADD CONSTRAINT one_off_thread_people_thread_id_fkey FOREIGN KEY (thread_id, org_id) REFERENCES public.one_off_threads(id, org_id) ON DELETE CASCADE;

--
-- Name: one_off_threads one_off_threads_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.one_off_threads
    ADD CONSTRAINT one_off_threads_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: open_letter_requests open_letter_requests_form_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.open_letter_requests
    ADD CONSTRAINT open_letter_requests_form_org_id_fkey FOREIGN KEY (form, org_id) REFERENCES public.forms(form, org_id);

--
-- Name: open_letter_requests open_letter_requests_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.open_letter_requests
    ADD CONSTRAINT open_letter_requests_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: open_letter_signatures open_letter_signatures_entry_id_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.open_letter_signatures
    ADD CONSTRAINT open_letter_signatures_entry_id_org_id_fkey FOREIGN KEY (entry_id, org_id) REFERENCES public.form_entries(id, org_id) ON DELETE CASCADE;

--
-- Name: open_letter_signatures open_letter_signatures_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.open_letter_signatures
    ADD CONSTRAINT open_letter_signatures_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: opt_outs opt_outs_message_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.opt_outs
    ADD CONSTRAINT opt_outs_message_id_fkey FOREIGN KEY (message_id, org_id) REFERENCES public.broadcast_messages(id, org_id) ON DELETE SET NULL (message_id);

--
-- Name: opt_outs opt_outs_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.opt_outs
    ADD CONSTRAINT opt_outs_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: organisation_keys organisation_keys_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organisation_keys
    ADD CONSTRAINT organisation_keys_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: politician_addresses politician_addresses_notable_person_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.politician_addresses
    ADD CONSTRAINT politician_addresses_notable_person_id_fkey FOREIGN KEY (notable_person_id, org_id) REFERENCES public.notable_people(id, org_id) ON DELETE CASCADE;

--
-- Name: politician_addresses politician_addresses_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.politician_addresses
    ADD CONSTRAINT politician_addresses_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: politician_domains politician_domains_notable_person_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.politician_domains
    ADD CONSTRAINT politician_domains_notable_person_id_fkey FOREIGN KEY (notable_person_id, org_id) REFERENCES public.notable_people(id, org_id) ON DELETE CASCADE;

--
-- Name: politician_domains politician_domains_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.politician_domains
    ADD CONSTRAINT politician_domains_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: politicians politicians_notable_person_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.politicians
    ADD CONSTRAINT politicians_notable_person_fkey FOREIGN KEY (id, kind, org_id) REFERENCES public.notable_people(id, kind, org_id) ON DELETE CASCADE;

--
-- Name: politicians politicians_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.politicians
    ADD CONSTRAINT politicians_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: postcode_places postcode_places_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.postcode_places
    ADD CONSTRAINT postcode_places_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: preference_choices preference_choices_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.preference_choices
    ADD CONSTRAINT preference_choices_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: preference_links preference_links_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.preference_links
    ADD CONSTRAINT preference_links_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: press_coverage press_coverage_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.press_coverage
    ADD CONSTRAINT press_coverage_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: press_coverage press_coverage_outlet_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.press_coverage
    ADD CONSTRAINT press_coverage_outlet_id_fkey FOREIGN KEY (outlet_id, org_id) REFERENCES public.press_outlets(id, org_id) ON DELETE RESTRICT;

--
-- Name: press_finds press_finds_coverage_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.press_finds
    ADD CONSTRAINT press_finds_coverage_id_fkey FOREIGN KEY (coverage_id, org_id) REFERENCES public.press_coverage(id, org_id) ON DELETE RESTRICT;

--
-- Name: press_finds press_finds_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.press_finds
    ADD CONSTRAINT press_finds_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: press_outlets press_outlets_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.press_outlets
    ADD CONSTRAINT press_outlets_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: press_search press_search_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.press_search
    ADD CONSTRAINT press_search_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: press_sources press_sources_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.press_sources
    ADD CONSTRAINT press_sources_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: press_sources press_sources_outlet_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.press_sources
    ADD CONSTRAINT press_sources_outlet_id_fkey FOREIGN KEY (outlet_id, org_id) REFERENCES public.press_outlets(id, org_id) ON DELETE SET NULL (outlet_id);

--
-- Name: proxies proxies_notable_person_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.proxies
    ADD CONSTRAINT proxies_notable_person_id_fkey FOREIGN KEY (notable_person_id, org_id) REFERENCES public.notable_people(id, org_id) ON DELETE CASCADE;

--
-- Name: proxies proxies_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.proxies
    ADD CONSTRAINT proxies_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: saved_filters saved_filters_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.saved_filters
    ADD CONSTRAINT saved_filters_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: send_events send_events_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.send_events
    ADD CONSTRAINT send_events_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: send_events send_events_send_id_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.send_events
    ADD CONSTRAINT send_events_send_id_org_id_fkey FOREIGN KEY (send_id, org_id) REFERENCES public.sends(id, org_id) ON DELETE CASCADE;

--
-- Name: sends sends_broadcast_answer_id_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sends
    ADD CONSTRAINT sends_broadcast_answer_id_org_id_fkey FOREIGN KEY (broadcast_answer_id, org_id) REFERENCES public.broadcast_answers(id, org_id) ON DELETE SET NULL (broadcast_answer_id);

--
-- Name: sends sends_broadcast_message_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sends
    ADD CONSTRAINT sends_broadcast_message_id_fkey FOREIGN KEY (broadcast_message_id, org_id) REFERENCES public.broadcast_messages(id, org_id) ON DELETE SET NULL (broadcast_message_id);

--
-- Name: sends sends_letter_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sends
    ADD CONSTRAINT sends_letter_id_fkey FOREIGN KEY (letter_id, org_id) REFERENCES public.letters(id, org_id) ON DELETE SET NULL (letter_id);

--
-- Name: sends sends_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sends
    ADD CONSTRAINT sends_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: sends sends_waiting_room_message_id_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sends
    ADD CONSTRAINT sends_waiting_room_message_id_org_id_fkey FOREIGN KEY (waiting_room_message_id, org_id) REFERENCES public.waiting_room_messages(id, org_id) ON DELETE SET NULL (waiting_room_message_id);

--
-- Name: signup_upload_entries signup_upload_entries_entry_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.signup_upload_entries
    ADD CONSTRAINT signup_upload_entries_entry_id_fkey FOREIGN KEY (entry_id, org_id) REFERENCES public.form_entries(id, org_id) ON DELETE CASCADE;

--
-- Name: signup_upload_entries signup_upload_entries_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.signup_upload_entries
    ADD CONSTRAINT signup_upload_entries_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: signup_upload_entries signup_upload_entries_upload_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.signup_upload_entries
    ADD CONSTRAINT signup_upload_entries_upload_id_fkey FOREIGN KEY (upload_id, org_id) REFERENCES public.signup_uploads(id, org_id) ON DELETE CASCADE;

--
-- Name: signup_uploads signup_uploads_event_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.signup_uploads
    ADD CONSTRAINT signup_uploads_event_id_fkey FOREIGN KEY (event_id, org_id) REFERENCES public.luma_events(id, org_id) ON DELETE SET NULL (event_id);

--
-- Name: signup_uploads signup_uploads_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.signup_uploads
    ADD CONSTRAINT signup_uploads_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: staff_nav_seen staff_nav_seen_email_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.staff_nav_seen
    ADD CONSTRAINT staff_nav_seen_email_fkey FOREIGN KEY (email) REFERENCES public.staff_accounts(email) ON DELETE CASCADE;

--
-- Name: staff_nav_seen staff_nav_seen_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.staff_nav_seen
    ADD CONSTRAINT staff_nav_seen_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: staff_permissions staff_permissions_email_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.staff_permissions
    ADD CONSTRAINT staff_permissions_email_fkey FOREIGN KEY (email) REFERENCES public.staff_accounts(email) ON DELETE CASCADE;

--
-- Name: staff_permissions staff_permissions_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.staff_permissions
    ADD CONSTRAINT staff_permissions_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: staff_sessions staff_sessions_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.staff_sessions
    ADD CONSTRAINT staff_sessions_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: supporter_links supporter_links_civicrm_contact_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.supporter_links
    ADD CONSTRAINT supporter_links_civicrm_contact_id_fkey FOREIGN KEY (civicrm_contact_id, org_id) REFERENCES public.civicrm_contacts(contact_id, org_id) ON DELETE CASCADE;

--
-- Name: supporter_links supporter_links_form_entry_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.supporter_links
    ADD CONSTRAINT supporter_links_form_entry_id_fkey FOREIGN KEY (form_entry_id, org_id) REFERENCES public.form_entries(id, org_id) ON DELETE CASCADE;

--
-- Name: supporter_links supporter_links_luma_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.supporter_links
    ADD CONSTRAINT supporter_links_luma_user_id_fkey FOREIGN KEY (luma_user_id, org_id) REFERENCES public.luma_people(user_id, org_id) ON DELETE CASCADE;

--
-- Name: supporter_links supporter_links_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.supporter_links
    ADD CONSTRAINT supporter_links_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: supporter_links supporter_links_supporter_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.supporter_links
    ADD CONSTRAINT supporter_links_supporter_id_fkey FOREIGN KEY (supporter_id, org_id) REFERENCES public.supporters(id, org_id) ON DELETE CASCADE;

--
-- Name: supporter_merges supporter_merges_into_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.supporter_merges
    ADD CONSTRAINT supporter_merges_into_id_fkey FOREIGN KEY (into_id, org_id) REFERENCES public.supporters(id, org_id) ON DELETE CASCADE;

--
-- Name: supporter_merges supporter_merges_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.supporter_merges
    ADD CONSTRAINT supporter_merges_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: supporters supporters_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.supporters
    ADD CONSTRAINT supporters_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: text_pictures text_pictures_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.text_pictures
    ADD CONSTRAINT text_pictures_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: unmatched_mail unmatched_mail_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.unmatched_mail
    ADD CONSTRAINT unmatched_mail_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: unreachable_numbers unreachable_numbers_message_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.unreachable_numbers
    ADD CONSTRAINT unreachable_numbers_message_id_fkey FOREIGN KEY (message_id, org_id) REFERENCES public.broadcast_messages(id, org_id) ON DELETE SET NULL (message_id);

--
-- Name: unreachable_numbers unreachable_numbers_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.unreachable_numbers
    ADD CONSTRAINT unreachable_numbers_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: waiting_room waiting_room_entry_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.waiting_room
    ADD CONSTRAINT waiting_room_entry_id_fkey FOREIGN KEY (entry_id, org_id) REFERENCES public.form_entries(id, org_id) ON DELETE SET NULL (entry_id);

--
-- Name: waiting_room_links waiting_room_links_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.waiting_room_links
    ADD CONSTRAINT waiting_room_links_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: waiting_room_messages waiting_room_messages_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.waiting_room_messages
    ADD CONSTRAINT waiting_room_messages_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: waiting_room_messages waiting_room_messages_person_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.waiting_room_messages
    ADD CONSTRAINT waiting_room_messages_person_id_fkey FOREIGN KEY (person_id, org_id) REFERENCES public.waiting_room(id, org_id) ON DELETE CASCADE;

--
-- Name: waiting_room waiting_room_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.waiting_room
    ADD CONSTRAINT waiting_room_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: watchers watchers_campaign_slug_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.watchers
    ADD CONSTRAINT watchers_campaign_slug_fkey FOREIGN KEY (campaign_slug, org_id) REFERENCES public.campaigns(slug, org_id) ON DELETE CASCADE;

--
-- Name: watchers watchers_conference_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.watchers
    ADD CONSTRAINT watchers_conference_id_fkey FOREIGN KEY (conference_id, org_id) REFERENCES public.conferences(id, org_id) ON DELETE CASCADE;

--
-- Name: watchers watchers_email_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.watchers
    ADD CONSTRAINT watchers_email_fkey FOREIGN KEY (email) REFERENCES public.staff_accounts(email) ON DELETE CASCADE;

--
-- Name: watchers watchers_mailing_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.watchers
    ADD CONSTRAINT watchers_mailing_id_fkey FOREIGN KEY (mailing_id, org_id) REFERENCES public.mailings(id, org_id) ON DELETE CASCADE;

--
-- Name: watchers watchers_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.watchers
    ADD CONSTRAINT watchers_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: whatsapp_erased whatsapp_erased_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.whatsapp_erased
    ADD CONSTRAINT whatsapp_erased_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: whatsapp_template_variants whatsapp_template_variants_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.whatsapp_template_variants
    ADD CONSTRAINT whatsapp_template_variants_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: whatsapp_templates whatsapp_templates_conditional_variant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.whatsapp_templates
    ADD CONSTRAINT whatsapp_templates_conditional_variant_id_fkey FOREIGN KEY (conditional_variant_id, org_id) REFERENCES public.whatsapp_template_variants(id, org_id);

--
-- Name: whatsapp_templates whatsapp_templates_default_variant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.whatsapp_templates
    ADD CONSTRAINT whatsapp_templates_default_variant_id_fkey FOREIGN KEY (default_variant_id, org_id) REFERENCES public.whatsapp_template_variants(id, org_id);

--
-- Name: whatsapp_templates whatsapp_templates_org_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.whatsapp_templates
    ADD CONSTRAINT whatsapp_templates_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organisations(id);

--
-- Name: ask_kind_statuses; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.ask_kind_statuses ENABLE ROW LEVEL SECURITY;

--
-- Name: ask_statuses; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.ask_statuses ENABLE ROW LEVEL SECURITY;

--
-- Name: asks; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.asks ENABLE ROW LEVEL SECURITY;

--
-- Name: audit_log; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;

--
-- Name: broadcast_answers; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.broadcast_answers ENABLE ROW LEVEL SECURITY;

--
-- Name: broadcast_headers; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.broadcast_headers ENABLE ROW LEVEL SECURITY;

--
-- Name: broadcast_message_events; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.broadcast_message_events ENABLE ROW LEVEL SECURITY;

--
-- Name: broadcast_messages; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.broadcast_messages ENABLE ROW LEVEL SECURITY;

--
-- Name: broadcast_replies; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.broadcast_replies ENABLE ROW LEVEL SECURITY;

--
-- Name: campaign_letters; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.campaign_letters ENABLE ROW LEVEL SECURITY;

--
-- Name: campaigns; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;

--
-- Name: city_places; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.city_places ENABLE ROW LEVEL SECURITY;

--
-- Name: civicrm_contacts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.civicrm_contacts ENABLE ROW LEVEL SECURITY;

--
-- Name: civicrm_erased; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.civicrm_erased ENABLE ROW LEVEL SECURITY;

--
-- Name: civicrm_updates; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.civicrm_updates ENABLE ROW LEVEL SECURITY;

--
-- Name: conference_events; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.conference_events ENABLE ROW LEVEL SECURITY;

--
-- Name: conference_signups; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.conference_signups ENABLE ROW LEVEL SECURITY;

--
-- Name: conferences; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.conferences ENABLE ROW LEVEL SECURITY;

--
-- Name: deals_with; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.deals_with ENABLE ROW LEVEL SECURITY;

--
-- Name: email_blocks; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.email_blocks ENABLE ROW LEVEL SECURITY;

--
-- Name: email_erased; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.email_erased ENABLE ROW LEVEL SECURITY;

--
-- Name: email_problems; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.email_problems ENABLE ROW LEVEL SECURITY;

--
-- Name: email_sends; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.email_sends ENABLE ROW LEVEL SECURITY;

--
-- Name: errors_seen; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.errors_seen ENABLE ROW LEVEL SECURITY;

--
-- Name: event_docs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.event_docs ENABLE ROW LEVEL SECURITY;

--
-- Name: event_owners; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.event_owners ENABLE ROW LEVEL SECURITY;

--
-- Name: form_entries; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.form_entries ENABLE ROW LEVEL SECURITY;

--
-- Name: form_entry_luma; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.form_entry_luma ENABLE ROW LEVEL SECURITY;

--
-- Name: forms; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.forms ENABLE ROW LEVEL SECURITY;

--
-- Name: gmail_connections; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.gmail_connections ENABLE ROW LEVEL SECURITY;

--
-- Name: import_runs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.import_runs ENABLE ROW LEVEL SECURITY;

--
-- Name: job_presses; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.job_presses ENABLE ROW LEVEL SECURITY;

--
-- Name: letter_answers; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.letter_answers ENABLE ROW LEVEL SECURITY;

--
-- Name: letter_events; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.letter_events ENABLE ROW LEVEL SECURITY;

--
-- Name: letter_relays; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.letter_relays ENABLE ROW LEVEL SECURITY;

--
-- Name: letter_replies; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.letter_replies ENABLE ROW LEVEL SECURITY;

--
-- Name: letters; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.letters ENABLE ROW LEVEL SECURITY;

--
-- Name: letters_from_pauseai; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.letters_from_pauseai ENABLE ROW LEVEL SECURITY;

--
-- Name: letters_from_supporters; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.letters_from_supporters ENABLE ROW LEVEL SECURITY;

--
-- Name: luma_erased; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.luma_erased ENABLE ROW LEVEL SECURITY;

--
-- Name: luma_event_hosts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.luma_event_hosts ENABLE ROW LEVEL SECURITY;

--
-- Name: luma_events; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.luma_events ENABLE ROW LEVEL SECURITY;

--
-- Name: luma_guests; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.luma_guests ENABLE ROW LEVEL SECURITY;

--
-- Name: luma_import_state; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.luma_import_state ENABLE ROW LEVEL SECURITY;

--
-- Name: luma_people; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.luma_people ENABLE ROW LEVEL SECURITY;

--
-- Name: mailing_attachments; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.mailing_attachments ENABLE ROW LEVEL SECURITY;

--
-- Name: mailings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.mailings ENABLE ROW LEVEL SECURITY;

--
-- Name: named_places; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.named_places ENABLE ROW LEVEL SECURITY;

--
-- Name: not_emailed; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.not_emailed ENABLE ROW LEVEL SECURITY;

--
-- Name: notable_people; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.notable_people ENABLE ROW LEVEL SECURITY;

--
-- Name: notes; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.notes ENABLE ROW LEVEL SECURITY;

--
-- Name: notification_sends; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.notification_sends ENABLE ROW LEVEL SECURITY;

--
-- Name: notifications; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

--
-- Name: one_off_erased; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.one_off_erased ENABLE ROW LEVEL SECURITY;

--
-- Name: one_off_messages; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.one_off_messages ENABLE ROW LEVEL SECURITY;

--
-- Name: one_off_thread_people; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.one_off_thread_people ENABLE ROW LEVEL SECURITY;

--
-- Name: one_off_threads; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.one_off_threads ENABLE ROW LEVEL SECURITY;

--
-- Name: open_letter_requests; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.open_letter_requests ENABLE ROW LEVEL SECURITY;

--
-- Name: open_letter_signatures; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.open_letter_signatures ENABLE ROW LEVEL SECURITY;

--
-- Name: opt_outs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.opt_outs ENABLE ROW LEVEL SECURITY;

--
-- Name: organisation_keys; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.organisation_keys ENABLE ROW LEVEL SECURITY;

--
-- Name: ask_kind_statuses own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.ask_kind_statuses USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: ask_statuses own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.ask_statuses USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: asks own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.asks USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: audit_log own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.audit_log USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: broadcast_answers own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.broadcast_answers USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: broadcast_headers own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.broadcast_headers USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: broadcast_message_events own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.broadcast_message_events USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: broadcast_messages own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.broadcast_messages USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: broadcast_replies own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.broadcast_replies USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: campaign_letters own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.campaign_letters USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: campaigns own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.campaigns USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: city_places own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.city_places USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: civicrm_contacts own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.civicrm_contacts USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: civicrm_erased own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.civicrm_erased USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: civicrm_updates own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.civicrm_updates USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: conference_events own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.conference_events USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: conference_signups own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.conference_signups USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: conferences own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.conferences USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: deals_with own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.deals_with USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: email_blocks own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.email_blocks USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: email_erased own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.email_erased USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: email_problems own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.email_problems USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: email_sends own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.email_sends USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: errors_seen own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.errors_seen USING (((org_id IS NULL) OR (org_id = (current_setting('app.org'::text))::smallint))) WITH CHECK (((org_id IS NULL) OR (org_id = (current_setting('app.org'::text))::smallint)));

--
-- Name: event_docs own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.event_docs USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: event_owners own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.event_owners USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: form_entries own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.form_entries USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: form_entry_luma own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.form_entry_luma USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: forms own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.forms USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: gmail_connections own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.gmail_connections USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: import_runs own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.import_runs USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: job_presses own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.job_presses USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: letter_answers own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.letter_answers USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: letter_events own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.letter_events USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: letter_relays own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.letter_relays USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: letter_replies own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.letter_replies USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: letters own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.letters USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: letters_from_pauseai own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.letters_from_pauseai USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: letters_from_supporters own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.letters_from_supporters USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: luma_erased own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.luma_erased USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: luma_event_hosts own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.luma_event_hosts USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: luma_events own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.luma_events USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: luma_guests own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.luma_guests USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: luma_import_state own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.luma_import_state USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: luma_people own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.luma_people USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: mailing_attachments own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.mailing_attachments USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: mailings own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.mailings USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: named_places own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.named_places USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: not_emailed own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.not_emailed USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: notable_people own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.notable_people USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: notes own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.notes USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: notification_sends own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.notification_sends USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: notifications own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.notifications USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: one_off_erased own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.one_off_erased USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: one_off_messages own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.one_off_messages USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: one_off_thread_people own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.one_off_thread_people USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: one_off_threads own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.one_off_threads USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: open_letter_requests own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.open_letter_requests USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: open_letter_signatures own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.open_letter_signatures USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: opt_outs own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.opt_outs USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: organisation_keys own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.organisation_keys USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: politician_addresses own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.politician_addresses USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: politician_domains own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.politician_domains USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: politicians own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.politicians USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: postcode_places own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.postcode_places USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: preference_choices own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.preference_choices USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: preference_links own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.preference_links USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: press_coverage own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.press_coverage USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: press_finds own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.press_finds USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: press_outlets own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.press_outlets USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: press_search own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.press_search USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: press_sources own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.press_sources USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: proxies own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.proxies USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: saved_filters own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.saved_filters USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: send_events own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.send_events USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: sends own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.sends USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: signup_upload_entries own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.signup_upload_entries USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: signup_uploads own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.signup_uploads USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: staff_nav_seen own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.staff_nav_seen USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: staff_permissions own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.staff_permissions USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: staff_sessions own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.staff_sessions USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: supporter_links own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.supporter_links USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: supporter_merges own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.supporter_merges USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: supporters own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.supporters USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: text_pictures own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.text_pictures USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: unmatched_mail own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.unmatched_mail USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: unreachable_numbers own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.unreachable_numbers USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: waiting_room own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.waiting_room USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: waiting_room_links own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.waiting_room_links USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: waiting_room_messages own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.waiting_room_messages USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: watchers own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.watchers USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: whatsapp_erased own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.whatsapp_erased USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: whatsapp_template_variants own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.whatsapp_template_variants USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: whatsapp_templates own_organisation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_organisation ON public.whatsapp_templates USING ((org_id = (current_setting('app.org'::text))::smallint)) WITH CHECK ((org_id = (current_setting('app.org'::text))::smallint));

--
-- Name: politician_addresses; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.politician_addresses ENABLE ROW LEVEL SECURITY;

--
-- Name: politician_domains; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.politician_domains ENABLE ROW LEVEL SECURITY;

--
-- Name: politicians; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.politicians ENABLE ROW LEVEL SECURITY;

--
-- Name: postcode_places; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.postcode_places ENABLE ROW LEVEL SECURITY;

--
-- Name: preference_choices; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.preference_choices ENABLE ROW LEVEL SECURITY;

--
-- Name: preference_links; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.preference_links ENABLE ROW LEVEL SECURITY;

--
-- Name: press_coverage; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.press_coverage ENABLE ROW LEVEL SECURITY;

--
-- Name: press_finds; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.press_finds ENABLE ROW LEVEL SECURITY;

--
-- Name: press_outlets; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.press_outlets ENABLE ROW LEVEL SECURITY;

--
-- Name: press_search; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.press_search ENABLE ROW LEVEL SECURITY;

--
-- Name: press_sources; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.press_sources ENABLE ROW LEVEL SECURITY;

--
-- Name: proxies; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.proxies ENABLE ROW LEVEL SECURITY;

--
-- Name: saved_filters; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.saved_filters ENABLE ROW LEVEL SECURITY;

--
-- Name: send_events; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.send_events ENABLE ROW LEVEL SECURITY;

--
-- Name: sends; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.sends ENABLE ROW LEVEL SECURITY;

--
-- Name: signup_upload_entries; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.signup_upload_entries ENABLE ROW LEVEL SECURITY;

--
-- Name: signup_uploads; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.signup_uploads ENABLE ROW LEVEL SECURITY;

--
-- Name: staff_nav_seen; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.staff_nav_seen ENABLE ROW LEVEL SECURITY;

--
-- Name: staff_permissions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.staff_permissions ENABLE ROW LEVEL SECURITY;

--
-- Name: staff_sessions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.staff_sessions ENABLE ROW LEVEL SECURITY;

--
-- Name: supporter_links; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.supporter_links ENABLE ROW LEVEL SECURITY;

--
-- Name: supporter_merges; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.supporter_merges ENABLE ROW LEVEL SECURITY;

--
-- Name: supporters; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.supporters ENABLE ROW LEVEL SECURITY;

--
-- Name: text_pictures; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.text_pictures ENABLE ROW LEVEL SECURITY;

--
-- Name: unmatched_mail; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.unmatched_mail ENABLE ROW LEVEL SECURITY;

--
-- Name: unreachable_numbers; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.unreachable_numbers ENABLE ROW LEVEL SECURITY;

--
-- Name: waiting_room; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.waiting_room ENABLE ROW LEVEL SECURITY;

--
-- Name: waiting_room_links; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.waiting_room_links ENABLE ROW LEVEL SECURITY;

--
-- Name: waiting_room_messages; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.waiting_room_messages ENABLE ROW LEVEL SECURITY;

--
-- Name: watchers; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.watchers ENABLE ROW LEVEL SECURITY;

--
-- Name: whatsapp_erased; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.whatsapp_erased ENABLE ROW LEVEL SECURITY;

--
-- Name: whatsapp_template_variants; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.whatsapp_template_variants ENABLE ROW LEVEL SECURITY;

--
-- Name: whatsapp_templates; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.whatsapp_templates ENABLE ROW LEVEL SECURITY;

--
-- PostgreSQL database dump complete
--
