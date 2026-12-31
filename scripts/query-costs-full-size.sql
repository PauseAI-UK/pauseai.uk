-- A database filled to about the size the real one reaches in a year, for
-- `npm run query-costs -- --full-size` (scripts/query-costs.mjs): the
-- tables that keep growing, each to a round number above what a year of
-- PauseAI UK's campaigning could bring, and the politicians to the number
-- in the UK's parliaments. Run once, on a migrated database, which each
-- test file then copies. Everything is made up: the addresses are
-- example.com's, the people "Person 123".
--
-- The same people turn up in several places, as they do: an address is
-- shared by a form entry, a Luma person and a CiviCRM contact, so the
-- supporters and their links come out as the matcher would make them.
-- Times are spread over the last year.

-- ---------------------------------------------------------- politicians

-- Every seat in the five houses, near enough: the Commons, the Lords, and
-- the three devolved parliaments.
WITH made AS (
  INSERT INTO notable_people (kind, name, salutation, email, status, created_at, updated_at)
  SELECT 'politician', 'Politician ' || n, 'Dear Politician ' || n, 'politician' || n || '@example.com',
    CASE WHEN n % 40 = 0 THEN 'left_office' ELSE 'in_office' END, now() - interval '1 year', now() - (n % 300) * interval '1 day'
  FROM generate_series(1, 1500) n
  RETURNING id
)
INSERT INTO politicians (id, house, constituency, party, country)
SELECT id,
  (ARRAY['commons', 'commons', 'lords', 'lords', 'scottish-parliament', 'senedd', 'ni-assembly'])[1 + id % 7],
  'Constituency ' || id, (ARRAY['Labour', 'Conservative', 'Liberal Democrat', 'SNP', 'Green', 'Reform UK'])[1 + id % 6],
  (ARRAY['england', 'scotland', 'wales', 'northern-ireland'])[1 + id % 4]
FROM made;

-- The addresses Parliament lists for each, an office's for most, and one staff added for some.
INSERT INTO politician_addresses (address, notable_person_id, source, added_by)
SELECT 'politician' || p.id || '.' || s.source || '@example.com', p.id, s.source,
  CASE WHEN s.source = 'staff' THEN 'jo@pauseai.uk' END
FROM politicians p, (VALUES ('parliament'), ('office'), ('staff')) s (source)
WHERE NOT p.is_test AND (s.source = 'parliament' OR (s.source = 'office' AND p.id % 4 <> 0) OR p.id % 5 = 0);

-- ---------------------------------------------------------- form entries

-- Sign-ups and letter writers. A person's address is person<n>@example.com,
-- shared with their Luma person and CiviCRM contact below.
INSERT INTO form_entries (form, created_at, name, email, phone, city, postcode, contact_consent, utm_source)
SELECT (ARRAY['email-your-mp', 'email-your-mp', 'web-form', 'march-2026-11', 'paper-signup'])[1 + n % 5],
  now() - (n % 365) * interval '1 day' - (n % 1440) * interval '1 minute',
  'Person ' || (n % 60000), 'person' || (n % 60000) || '@example.com',
  CASE WHEN n % 3 = 0 THEN '+447700' || lpad((n % 900000)::text, 6, '0') END,
  'City ' || (n % 200), 'M1 1AE', n % 2 = 0, CASE WHEN n % 4 = 0 THEN 'nl' END
FROM generate_series(1, 80000) n;

-- ---------------------------------------------------------- letters

-- A letter from each email-your-mp entry, to a politician, most sent.
CREATE TEMP TABLE fill_letters ON COMMIT DROP AS
SELECT nextval(pg_get_serial_sequence('letters', 'id')) AS id, f.id AS entry_id, f.created_at,
  (SELECT min(id) FROM notable_people) + f.id % 1500 AS person, f.id % 20 AS n
FROM form_entries f WHERE f.form = 'email-your-mp';
INSERT INTO letters (id, kind, notable_person_id, status, created_at, sent_at, replied_at) OVERRIDING SYSTEM VALUE
SELECT id, 'supporter', person,
  CASE WHEN n = 0 THEN 'bounced' WHEN n = 1 THEN 'not_sent' ELSE 'sent' END,
  created_at, CASE WHEN n <> 1 THEN created_at + interval '5 seconds' END,
  CASE WHEN n IN (2, 3) THEN created_at + interval '3 days' END
FROM fill_letters;
INSERT INTO letters_from_supporters (id, entry_id, campaign, subject, postmark_mailbox)
SELECT id, entry_id, (ARRAY['regulate-letter-pm', 'support-sobel-bill'])[1 + n % 2], 'Please back a pause', 'fill-' || id
FROM fill_letters;
INSERT INTO letter_events (letter_id, at, status, details)
SELECT id, created_at + s * interval '1 minute', (ARRAY['queued', 'sending', 'sent'])[s], '{}'
FROM fill_letters, generate_series(1, 3) s;

-- PauseAI's own letters: each politician, from each of the migrations' mailings.
WITH made AS (
  INSERT INTO letters (kind, notable_person_id, status, created_at, sent_at)
  SELECT 'pauseai', p.id, 'sent', now() - (m.id * 40) * interval '1 day', now() - (m.id * 40) * interval '1 day'
  FROM mailings m, notable_people p WHERE m.audience = 'politicians'
  RETURNING id, created_at
)
INSERT INTO letters_from_pauseai (id, mailing_id)
SELECT made.id, (SELECT m.id FROM mailings m WHERE m.audience = 'politicians' ORDER BY m.id LIMIT 1 OFFSET (made.id % 6))
FROM made;

-- ---------------------------------------------------------- Luma

INSERT INTO luma_events (id, name, url, start_at, access, location, first_seen_at, changed_at, created_at, tags)
SELECT 'evt-fill-' || n, 'Event ' || n, 'fill-' || n, now() - interval '1 year' + n * interval '1 day',
  'manage', jsonb_build_object('address', 'Venue ' || n, 'city', 'City ' || (n % 200)), now() - interval '1 year' + n * interval '1 day' - interval '30 days',
  now() - (n % 30) * interval '1 day', now() - interval '1 year' + n * interval '1 day' - interval '30 days',
  CASE WHEN n % 3 = 0 THEN '{Online}'::text[] ELSE '{}'::text[] END
FROM generate_series(1, 400) n;

INSERT INTO luma_people (user_id, email, name, contact_since, changed_at)
SELECT 'usr-fill-' || n, 'person' || (n * 2) || '@example.com', 'Person ' || (n * 2),
  CASE WHEN n % 2 = 0 THEN now() - (n % 365) * interval '1 day' END, now() - (n % 365) * interval '1 day'
FROM generate_series(1, 40000) n;

INSERT INTO luma_guests (id, event_id, user_id, approval_status, registered_at, changed_at)
SELECT 'gst-fill-' || n, 'evt-fill-' || (1 + n % 400), 'usr-fill-' || (1 + (n * 7) % 40000),
  (ARRAY['approved', 'approved', 'approved', 'pending_approval', 'waitlist', 'declined'])[1 + n % 6],
  now() - (n % 365) * interval '1 day', now() - (n % 365) * interval '1 day'
FROM generate_series(1, 120000) n;

-- ---------------------------------------------------------- CiviCRM

INSERT INTO civicrm_contacts (contact_id, email, on_hold, on_hold_since, no_bulk_email, no_bulk_email_since,
  do_not_email, do_not_email_since, do_not_phone, do_not_phone_since, do_not_sms, do_not_sms_since,
  newsletter, newsletter_since, volunteer_updates, volunteer_updates_since, first_seen_at, first_name, last_name, city,
  joined_date, intent)
SELECT 100000 + n, 'person' || (n * 3) || '@example.com', false, now() - interval '1 year', n % 10 = 0, now() - interval '1 year',
  false, now() - interval '1 year', false, now() - interval '1 year', false, now() - interval '1 year',
  (ARRAY['subscribed', 'unsubscribed', 'not_opted_in'])[1 + n % 3], now() - interval '1 year',
  (ARRAY['subscribed', 'not_on_list'])[1 + n % 2], now() - interval '1 year',
  now() - (n % 365) * interval '1 day', 'Person', (n * 3)::text, 'City ' || (n % 200),
  (now() - (n % 2000) * interval '1 day')::date, (ARRAY['act_now', 'volunteer', 'keep_informed', 'none'])[1 + n % 4]
FROM generate_series(1, 30000) n;

-- ---------------------------------------------------------- supporters

-- One supporter per address, linked to everything with it, as the matcher
-- makes them (as in tests/fixtures/staff-data.sql).
WITH emails AS (
  SELECT email, coalesce(contact_since, changed_at) AS first_seen FROM luma_people WHERE user_id LIKE 'usr-fill-%'
  UNION ALL
  SELECT lower(trim(email)), created_at FROM form_entries
  UNION ALL
  SELECT email, first_seen_at FROM civicrm_contacts WHERE contact_id > 100000
), firsts AS (
  SELECT email, min(first_seen) AS first_seen FROM emails GROUP BY email
), made AS (
  INSERT INTO supporters (created_at, first_seen_at) SELECT first_seen, first_seen FROM firsts ORDER BY first_seen, email
  RETURNING id, created_at
), keyed AS (
  SELECT m.id, f.email FROM (SELECT id, row_number() OVER (ORDER BY created_at, id) AS n FROM made) m
  JOIN (SELECT email, row_number() OVER (ORDER BY first_seen, email) AS n FROM firsts) f USING (n)
), luma_links AS (
  INSERT INTO supporter_links (supporter_id, luma_user_id, matched_by, matched_value, linked_at)
  SELECT k.id, p.user_id, 'email', k.email, p.changed_at FROM keyed k JOIN luma_people p ON p.email = k.email
), civicrm_links AS (
  INSERT INTO supporter_links (supporter_id, civicrm_contact_id, matched_by, matched_value, linked_at)
  SELECT k.id, c.contact_id, 'email', k.email, c.first_seen_at FROM keyed k JOIN civicrm_contacts c ON c.email = k.email
)
INSERT INTO supporter_links (supporter_id, form_entry_id, matched_by, matched_value, linked_at)
SELECT k.id, f.id, 'email', k.email, f.created_at FROM keyed k JOIN form_entries f ON lower(trim(f.email)) = k.email;

INSERT INTO notes (supporter_id, body, written_by, created_at)
SELECT id, 'Met at the march.', 'jo@pauseai.uk', created_at + interval '1 day' FROM supporters WHERE id % 10 = 0;
INSERT INTO notes (notable_person_id, body, written_by, created_at)
SELECT id, 'Her office says write by post.', 'jo@pauseai.uk', created_at FROM notable_people WHERE id % 5 = 0;

INSERT INTO opt_outs (address, list, source, source_ref, unsubscribed_at)
SELECT 'person' || n || '@example.com', (ARRAY['newsletter', 'events', 'volunteering', 'all'])[1 + n % 4], 'link',
  'fill-' || n, now() - (n % 365) * interval '1 day'
FROM generate_series(1, 60000, 9) n;

-- ---------------------------------------------------------- emails

WITH v AS (SELECT nextval(pg_get_serial_sequence('sends', 'id')) AS id, * FROM (
  SELECT l.sent_at, 'letter', l.id, 'politician' || (l.notable_person_id % 1500) || '@example.com', 'sent', 'pm-fill-' || l.id, 'postmark'
  FROM letters l WHERE l.sent_at IS NOT NULL
) AS v0 (at, purpose, letter_id, address, outcome, message_id, provider)),
sent AS (INSERT INTO sends (id, at, purpose, letter_id, address, outcome, message_id, provider, went_as) OVERRIDING SYSTEM VALUE
  SELECT id, at, purpose, letter_id::bigint, address, outcome, message_id, provider, 'email' FROM v)
INSERT INTO email_sends (send_id, provider)
SELECT id, provider FROM v;
WITH v AS (SELECT nextval(pg_get_serial_sequence('sends', 'id')) AS id, * FROM (
  SELECT now() - (n % 365) * interval '1 day' - (n % 1440) * interval '1 minute',
    (ARRAY['letter-copy', 'supporter-notice', 'staff-alert', 'mailing'])[1 + n % 4],
    'person' || (n % 60000) || '@example.com', CASE WHEN n % 50 = 0 THEN 'failed' ELSE 'sent' END,
    CASE WHEN n % 50 <> 0 THEN 'pm-fill-x' || n END, 'postmark'
  FROM generate_series(1, 300000) n
) AS v0 (at, purpose, address, outcome, message_id, provider)),
sent AS (INSERT INTO sends (id, at, purpose, address, outcome, message_id, provider, went_as) OVERRIDING SYSTEM VALUE
  SELECT id, at, purpose, address, outcome, message_id, provider, 'email' FROM v)
INSERT INTO email_sends (send_id, provider)
SELECT id, provider FROM v;

INSERT INTO email_problems (at, address, message_id, kind, reason, can_reset)
SELECT now() - (n % 365) * interval '1 day', 'person' || n || '@example.com', 'pm-fill-x' || n,
  (ARRAY['hard', 'soft', 'complaint'])[1 + n % 3], 'Mailbox full', n % 3 <> 2
FROM generate_series(1, 60000, 20) n;

-- ---------------------------------------------------------- broadcasts

-- Fortnightly emails to supporters, each to everyone.
WITH made AS (
  INSERT INTO mailings (title, subject, audience, channel, provider, topic, filter, body, created_by, sent_from, from_name, due_at, state, created_at)
  SELECT 'Update ' || n, 'Update ' || n, 'supporters', 'email', 'gmail', 'newsletter', '{"list": "supporters", "params": {}}'::jsonb,
    '{"type": "doc", "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Hello"}]}]}'::jsonb,
    'jo@pauseai.uk', 'jo@pauseai.uk', 'Jo', now() - (n * 14) * interval '1 day', 'sent', now() - (n * 14 + 1) * interval '1 day'
  FROM generate_series(1, 26) n
  RETURNING id, due_at
)
INSERT INTO broadcast_messages (mailing_id, supporter_id, address, status, sent_at)
SELECT m.id, s.id, 'person' || s.id || '@example.com', 'delivered', m.due_at
FROM made m JOIN supporters s ON s.id % 4 = m.id % 4;

-- ---------------------------------------------------------- logs

-- What staff and the jobs did: mostly the jobs' entries, which no page looks
-- up by their details, and a few hundred to a few thousand of each kind a
-- politician's or an address's page does: a status set or an edit for each
-- politician every few months, an address added or blocked now and then.
INSERT INTO audit_log (at, actor, action, details)
SELECT now() - (n % 365) * interval '1 day' - (n % 1440) * interval '1 minute',
  CASE WHEN n % 3 = 0 THEN 'jo@pauseai.uk' ELSE 'sync' END,
  CASE
    WHEN n % 100 = 0 THEN 'set status'
    WHEN n % 100 = 1 THEN 'edit politician'
    WHEN n % 500 = 2 THEN 'add politician address'
    WHEN n % 500 = 3 THEN 'block address'
    ELSE (ARRAY['import', 'send letter', 'sync luma', 'link supporter'])[1 + n % 4]
  END,
  CASE
    WHEN n % 100 = 0 THEN jsonb_build_object('politicianId', (SELECT min(id) FROM notable_people) + n % 1500,
      'ask', 'frontier-ai-letter', 'status', 'supportive')
    WHEN n % 100 = 1 THEN jsonb_build_object('id', (SELECT min(id) FROM notable_people) + n % 1500,
      'changed', CASE WHEN n % 3 = 0
        THEN jsonb_build_object('email', jsonb_build_array('old' || n || '@example.com', 'politician' || (n % 1500) || '@example.com'))
        ELSE jsonb_build_object('salutation', jsonb_build_array('Dear Sir', 'Dear Politician')) END)
    WHEN n % 500 = 2 THEN jsonb_build_object('politicianId', (SELECT min(id) FROM notable_people) + n % 1500,
      'address', 'office' || n || '@example.com')
    WHEN n % 500 = 3 THEN jsonb_build_object('address', 'person' || (n % 60000) || '@example.com')
    ELSE jsonb_build_object('count', n % 100)
  END
  -- Staff say why they changed an address or a salutation.
  || CASE WHEN n % 3 = 0 AND n % 100 = 1 OR n % 3 = 0 AND n % 500 = 2 THEN '{"note": "Their office asked"}'::jsonb ELSE '{}' END
FROM generate_series(1, 600000) n;

-- Each job every few minutes to every day, as the schedule runs them.
INSERT INTO import_runs (at, job, status, result)
SELECT now() - n * interval '15 minutes',
  (ARRAY['import-parliament', 'import-luma', 'read-gmail', 'send-mailings', 'import-civicrm', 'import-press', 'tidy-logs'])[1 + n % 7],
  CASE WHEN n % 11 = 0 THEN 'ok' ELSE 'unchanged' END, '{}'
FROM generate_series(1, 35000) n;

-- As the jobs would leave them.
REFRESH MATERIALIZED VIEW supporters_list_all;
