-- The fake data's second part, loaded once the site's own linking has made
-- the supporters from the first's records (tests/fixtures/staff-data.sql,
-- addFixtureData in scripts/fresh-database.mjs): one per email, then one per
-- UK mobile number, each with what's worked out about them. What follows
-- finds them by their links.

-- ----------------------------------------------------------- supporters

-- Jane Fixture was once two, the other's ID long gone.
INSERT INTO supporter_merges (from_id, into_id, merged_at)
SELECT (SELECT max(id) + 1000 FROM supporters), k.supporter_id, now() - interval '20 days'
FROM supporter_links k WHERE k.luma_user_id = 'usr-fixture-1';

-- Erin, erased, as eraseSupporter() (lib/server/erasure.ts) leaves it: her
-- supporter goes, and her Luma person with their registration; her
-- opt-out stays. The audit log's entry has her ID.
UPDATE audit_log SET details = jsonb_set(details, '{id}', to_jsonb(k.supporter_id))
FROM supporter_links k WHERE action = 'erase supporter' AND k.luma_user_id = 'usr-seed-20';
DELETE FROM supporters WHERE id = (SELECT supporter_id FROM supporter_links WHERE luma_user_id = 'usr-seed-20');
DELETE FROM luma_people WHERE user_id = 'usr-seed-20';

-- A saved filter on each list, one Samuel's.
INSERT INTO saved_filters (list, name, params, created_by, created_at) VALUES
  ('politicians', 'Labour in the Commons', '{"house": "commons", "party": "Labour"}', 'jo@pauseai.uk', now() - interval '2 days'),
  ('supporters', 'Near Leeds', '{"near": "Leeds", "within": "25"}', 'samuel.whitlock@pauseai.uk', now() - interval '5 days'),
  ('events', 'Past online events', '{"when": "past", "tag": "Online"}', 'jo@pauseai.uk', now() - interval '9 days');

-- Notes: two on Jane, one Jo's from an hour ago, with a link, which she can
-- still change, and Samuel's, edited; and one on Polly, from last week.
INSERT INTO notes (supporter_id, body, written_by, created_at, edited_at)
SELECT k.supporter_id, n.body, n.written_by, n.created_at, n.edited_at
FROM supporter_links k, (VALUES
  ('Met her at the London march. Slides from her talk: https://example.org/slides/london', 'jo@pauseai.uk',
   now() - interval '1 hour', NULL::timestamptz),
  ('Happy to flyer on Saturdays.', 'samuel.whitlock@pauseai.uk', now() - interval '3 days', now() - interval '3 days' + interval '10 minutes')
) n (body, written_by, created_at, edited_at)
WHERE k.luma_user_id = 'usr-fixture-1';
INSERT INTO notes (notable_person_id, body, written_by, created_at)
SELECT id, 'Her office says write to www.example.org/contact', 'jo@pauseai.uk', now() - interval '8 days'
FROM notable_people WHERE airtable_id = 'recPlaceholder';

-- A mailing to politicians sending, a third of the way: one of its three
-- letters sent, two to go. It goes from Jo's Gmail, which isn't connected
-- here, so the hourly job leaves it as it is. After every mailing a route's example names, so none of those IDs moves.
INSERT INTO mailings (title, subject, audience, channel, provider, filter, body, created_by, sent_from, from_name, due_at, state, ask, created_at, opened_at)
SELECT 'Edinburgh: last call', 'Edinburgh: last call', 'politicians', 'email', 'gmail', '{"list": "politicians", "params": {}}'::jsonb, b.body,
  'jo@pauseai.uk', 'jo@pauseai.uk', 'Jo Seed', now() - interval '2 hours', 'sending', 'edinburgh-conference-2026',
  now() - interval '1 day', now() - interval '3 hours'
FROM mailings b WHERE b.title = 'Meet us in Westminster';
CREATE TEMP TABLE seed_sending ON COMMIT DROP AS
SELECT nextval(pg_get_serial_sequence('letters', 'id')) AS id, m.id AS mailing_id, m.due_at, n.id AS person,
  n.salutation, n.name, row_number() OVER (ORDER BY n.name) AS n
FROM mailings m JOIN notable_people n ON n.airtable_id IN ('recDummy', 'recPlaceholder', 'recMorag')
WHERE m.title = 'Edinburgh: last call';
INSERT INTO letters (id, kind, notable_person_id, status, created_at, sent_at) OVERRIDING SYSTEM VALUE
SELECT s.id, 'pauseai', s.person, CASE WHEN s.n = 1 THEN 'sent' ELSE 'scheduled' END, s.due_at - interval '1 day',
  CASE WHEN s.n = 1 THEN s.due_at END
FROM seed_sending s;
INSERT INTO letters_from_pauseai (id, mailing_id, merge_values)
SELECT s.id, s.mailing_id, json_build_object('values', json_build_object('salutation', s.salutation, 'name', s.name), 'meets', '[]'::json)
FROM seed_sending s;
INSERT INTO letter_events (letter_id, at, status, details)
SELECT id, due_at, 'sent', jsonb_build_object('from', 'jo@pauseai.uk') FROM seed_sending WHERE n = 1;

-- Each mailing written here that has letters went to the politicians ticked
-- on the list, so it's to exactly those its letters are to.
UPDATE mailings m SET filter = m.filter || jsonb_build_object('picked', jsonb_build_object('ids',
    (SELECT jsonb_agg(l.notable_person_id ORDER BY l.notable_person_id) FROM letters_from_pauseai f JOIN letters l USING (id) WHERE f.mailing_id = m.id)))
WHERE m.audience = 'politicians' AND m.body IS NOT NULL AND EXISTS (SELECT 1 FROM letters_from_pauseai f WHERE f.mailing_id = m.id);

-- ------------------------------------------------- the old letters' text

-- What was kept of the letters written before the site could send them,
-- one of each: a form letter's text, its draft the form's version live then,
-- as each band of own words; a Postmark letter's from its copy; and the emails
-- that went, tagged imported. Their mailings, with their templates, are
-- below. Last, so no ID above moves.
UPDATE letters_from_supporters SET
  letter = '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Dear Ms Placeholder"}]},{"type":"paragraph","content":[{"type":"text","text":"I am a resident of Cities of London and Westminster and a supporter of PauseAI."}]},{"type":"paragraph","content":[{"type":"text","text":"I wrote this bit myself, as I worry about my children."}]},{"type":"paragraph","content":[{"type":"text","text":"Wendy Webform"}]}]}',
  draft = E'Dear Ms Placeholder\n\nI am a resident of Cities of London and Westminster and a supporter of PauseAI.\n\nWendy Webform',
  draft_approximate = false, own_words = 0.4
WHERE airtable_id = 'recWebWendyFrontier';
UPDATE letters_from_supporters SET
  letter = '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Dear Ms Dummy"}]},{"type":"paragraph","content":[{"type":"text","text":"Please hold AI companies liable."}]},{"type":"paragraph","content":[{"type":"text","text":"Wendy Webform"}]}]}',
  draft = E'Dear Ms Dummy\n\nPlease hold AI companies liable.\n\nWendy Webform',
  draft_approximate = false, own_words = 0
WHERE airtable_id = 'recWebWendyLiability';
UPDATE letters_from_supporters SET
  letter = '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Please, Lord Seedling, sign. I have thought hard about this, and I write as a parent, a teacher and a voter who has never written before."}]}]}',
  draft = E'Dear Lord Seedling\n\nWould you be willing to co-sign an open letter?\n\nDee Deepmind',
  draft_approximate = false, own_words = 0.9
WHERE airtable_id = 'recWebDee';
-- A form letter's email, as Joseph's mailbox had it, and an automatic reply to one.
WITH v AS (SELECT nextval(pg_get_serial_sequence('sends', 'id')) AS id, * FROM (
  SELECT l.sent_at, 'letter', s.id, lower(n.email), 'sent', 'gmail-old-form-' || s.id, 'gmail', 'joseph@pauseai.uk', 'old-form-' || s.id || '@mail.gmail.com', 'thread-old-form-' || s.id, s.subject, 'joseph@pauseai.uk', true
  FROM letters_from_supporters s JOIN letters l USING (id) JOIN notable_people n ON n.id = l.notable_person_id
  WHERE s.airtable_id IN ('recWebWendyFrontier', 'recWebWendyLiability') AND n.email IS NOT NULL
) AS v0 (at, purpose, letter_id, address, outcome, message_id, provider, sender, rfc_message_id, gmail_thread_id, subject, from_address, imported)),
sent AS (INSERT INTO sends (id, at, purpose, letter_id, address, outcome, message_id, provider, from_address, went_as) OVERRIDING SYSTEM VALUE
  SELECT id, at, purpose, letter_id::bigint, address, outcome, message_id, provider, from_address, 'email' FROM v)
INSERT INTO email_sends (send_id, provider, sender, rfc_message_id, gmail_thread_id, subject, imported)
SELECT id, provider, sender, rfc_message_id, gmail_thread_id, subject, imported FROM v;
INSERT INTO letter_events (letter_id, at, status, details)
SELECT s.id, l.sent_at + interval '1 minute', 'auto_reply', jsonb_build_object('from', lower(n.email), 'gmailMessageId', 'gmail-old-auto')
FROM letters_from_supporters s JOIN letters l USING (id) JOIN notable_people n ON n.id = l.notable_person_id
WHERE s.airtable_id = 'recWebWendyLiability';

-- A Postmark letter's text, from its copy Bcc'd to the policy inbox.
UPDATE letters_from_supporters SET letter = '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Dear MP, please back the bill. This is the letter as Postmark sent it."}]}]}'
WHERE id = (SELECT min(id) FROM letters_from_supporters WHERE postmark_mailbox IS NOT NULL);

-- The old letters' mailings, each kind of text: one of a
-- template, with one letter that fits and one that doesn't; one each its own;
-- and August's, from the send before and earlier letters, approximate, with no sent email.
INSERT INTO mailings (title, subject, ask, airtable_sent_between, audience, channel, provider, state, sent_from, old_letters_key, imported_text, imported_text_approximate) VALUES
  ('DeepMind: join 25 of your colleagues', 'Request to co-sign letter on Google''s breach of AI safety pledges', 'deepmind-letter', '[2025-07-08,2025-07-23)', 'politicians', 'email', 'gmail', 'sent', 'joseph@pauseai.info', 'deepmind-25',
   '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"field","attrs":{"field":"greeting"}}]},{"type":"paragraph","content":[{"type":"text","text":"Google broke its promise. Please join 25 of your colleagues."}]},{"type":"paragraph","content":[{"type":"field","attrs":{"field":"own"}}]},{"type":"paragraph","content":[{"type":"text","text":"Thank you for your consideration,"}]}]}', false),
  ('DeepMind: August, from the personal Gmail', 'Request to co-sign letter on Google''s breach of AI safety pledges', 'deepmind-letter', '[2025-08-06,2025-08-23)', 'politicians', 'email', 'gmail', 'sent', NULL, 'deepmind-august',
   '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"field","attrs":{"field":"greeting"}}]},{"type":"paragraph","content":[{"type":"text","text":"Please join "},{"type":"field","attrs":{"field":"colleagues"}},{"type":"text","text":" of your colleagues."}]}]}', true),
  ('Stuart Russell panel: invitation to speak', 'Invitation to speak on panel with Professor Stuart Russell', NULL, '[2026-06-15,2026-08-04)', 'politicians', 'email', 'gmail', 'sent', 'joseph@pauseai.info', 'russell-speak', NULL, false);
UPDATE mailings SET from_name = 'Joseph' WHERE old_letters_key = 'deepmind-august';
CREATE TEMP TABLE seed_old (politician text, key text, sent interval, merge_values jsonb, own_text text, reply text) ON COMMIT DROP;
INSERT INTO seed_old VALUES
  ('recPlaceholder', 'deepmind-25', '480 days', '{"values":{"greeting":"Dear Ms Placeholder,","own":"You spoke so well on the Bill."},"meets":[]}', NULL, NULL),
  ('recDummy', 'deepmind-25', '481 days', NULL, E'Dear Ms Dummy,\n\nA letter that fits no template.\n\nThank you for your consideration,', NULL),
  ('recPlaceholder', 'deepmind-august', '455 days', '{"values":{"greeting":"Dear Ms Placeholder,","colleagues":"50"},"meets":[]}', NULL, NULL),
  ('recDummy', 'russell-speak', '120 days', NULL, E'Dear Ms Dummy,\n\nWould you speak on a panel with Professor Russell?\n\nJoseph', 'fixture/morag-edinburgh.eml.gz');
CREATE TEMP TABLE seeded_old ON COMMIT DROP AS
SELECT nextval(pg_get_serial_sequence('letters', 'id')) AS id, o.* FROM seed_old o;
INSERT INTO letters (id, kind, notable_person_id, status, created_at, sent_at, replied_at) OVERRIDING SYSTEM VALUE
SELECT o.id, 'pauseai', n.id, 'sent', now() - o.sent, now() - o.sent, CASE WHEN o.reply IS NOT NULL THEN now() - o.sent + interval '1 day' END
FROM seeded_old o JOIN notable_people n ON n.airtable_id = o.politician;
INSERT INTO letters_from_pauseai (id, mailing_id, merge_values, own_text)
SELECT o.id, m.id, o.merge_values, o.own_text FROM seeded_old o JOIN mailings m ON m.old_letters_key = o.key;
-- The sent emails of those Joseph sent, imported. August's has none.
WITH v AS (SELECT nextval(pg_get_serial_sequence('sends', 'id')) AS id, * FROM (
  SELECT now() - o.sent, 'mailing', o.id, lower(n.email), 'sent', 'gmail-old-' || o.id, 'gmail', 'joseph@pauseai.uk', 'old-' || o.id || '@mail.gmail.com', 'thread-old-' || o.id, m.subject, m.sent_from, true
  FROM seeded_old o JOIN notable_people n ON n.airtable_id = o.politician JOIN mailings m ON m.old_letters_key = o.key
  WHERE m.sent_from IS NOT NULL
) AS v0 (at, purpose, letter_id, address, outcome, message_id, provider, sender, rfc_message_id, gmail_thread_id, subject, from_address, imported)),
sent AS (INSERT INTO sends (id, at, purpose, letter_id, address, outcome, message_id, provider, from_address, went_as) OVERRIDING SYSTEM VALUE
  SELECT id, at, purpose, letter_id::bigint, address, outcome, message_id, provider, from_address, 'email' FROM v)
INSERT INTO email_sends (send_id, provider, sender, rfc_message_id, gmail_thread_id, subject, imported)
SELECT id, provider, sender, rfc_message_id, gmail_thread_id, subject, imported FROM v;
-- A person's reply to one, kept whole; our answer; an automatic reply to another.
INSERT INTO letter_replies (letter_id, account, gmail_message_id, gmail_thread_id, rfc_message_id, from_address, from_name, subject, at, from_us, blob_key, size)
SELECT o.id, 'joseph@pauseai.uk', 'gmail-old-reply-' || o.id, 'thread-old-' || o.id, 'old-reply-' || o.id || '@parliament.uk', lower(n.email), n.name, 'Re: Invitation to speak on panel with Professor Stuart Russell', now() - o.sent + interval '1 day', false, o.reply, 400
FROM seeded_old o JOIN notable_people n ON n.airtable_id = o.politician WHERE o.reply IS NOT NULL;
-- Joseph's answer to it, sent from the letter's page, so it's no longer to check.
INSERT INTO letter_replies (letter_id, account, gmail_message_id, gmail_thread_id, rfc_message_id, from_address, from_name, subject, at, from_us, blob_key, size)
SELECT r.letter_id, r.account, 'gmail-old-answer-' || r.letter_id, r.gmail_thread_id, 'fixture-joseph-answer@mail.gmail.com', 'joseph@pauseai.uk', 'Joseph Example', r.subject, r.at + interval '2 hours', true, 'fixture/joseph-answer.eml.gz', 300
FROM letter_replies r WHERE r.gmail_message_id LIKE 'gmail-old-reply-%';
INSERT INTO letter_answers (reply_id, draft_id, sent_by, created_at, kept_id)
SELECT r.id, gen_random_uuid(), 'joseph@pauseai.uk', a.at, a.id
FROM letter_replies r JOIN letter_replies a ON a.letter_id = r.letter_id AND a.gmail_message_id LIKE 'gmail-old-answer-%'
WHERE r.gmail_message_id LIKE 'gmail-old-reply-%';
INSERT INTO letter_events (letter_id, at, status, details)
SELECT o.id, now() - o.sent + interval '1 minute', 'auto_reply', jsonb_build_object('from', lower(n.email), 'gmailMessageId', 'gmail-old-auto-' || o.id)
FROM seeded_old o JOIN notable_people n ON n.airtable_id = o.politician WHERE o.key = 'deepmind-25';

-- One-off emails, one of each: a thread only between PauseAI and a politician;
-- a thread with someone else in it, a volunteer forwarding what their MP said,
-- with an unknown-to-us sender; and a Parliament address we can't tie to anyone.
INSERT INTO one_off_threads (id, subject, someone_else, latest_at) OVERRIDING SYSTEM VALUE VALUES
  (1, 'Coffee next week?', false, now() - interval '30 days'),
  (2, 'Fwd: My MP''s answer', true, now() - interval '20 days'),
  (3, 'Room booking request', false, now() - interval '25 days');
SELECT setval(pg_get_serial_sequence('one_off_threads', 'id'), 3);
INSERT INTO one_off_thread_people (thread_id, notable_person_id)
SELECT t, n.id FROM (VALUES (1), (2)) AS ts (t) JOIN notable_people n ON n.airtable_id = 'recPlaceholder';
INSERT INTO one_off_messages (thread_id, account, gmail_message_id, gmail_thread_id, rfc_message_id, in_reply_to, from_address, from_name, to_line, cc_line, addresses, subject, at, from_us, blob_key, size) VALUES
  (1, 'joseph@pauseai.uk', 'gmail-one-off-1', 't-coffee', 'fixture-one-off-joseph@mail.gmail.com', '{}', 'joseph@pauseai.uk', 'Joseph Example', 'Polly Placeholder <polly.placeholder.mp@parliament.uk>', '', '{joseph@pauseai.uk,polly.placeholder.mp@parliament.uk}', 'Coffee next week?', now() - interval '31 days', true, 'fixture/one-off-joseph.eml.gz', 300),
  (1, 'joseph@pauseai.uk', 'gmail-one-off-2', 't-coffee', 'fixture-one-off-polly@parliament.uk', '{fixture-one-off-joseph@mail.gmail.com}', 'polly.placeholder.mp@parliament.uk', 'Polly Placeholder', 'Joseph Example <joseph@pauseai.uk>', '', '{joseph@pauseai.uk,polly.placeholder.mp@parliament.uk}', 'Re: Coffee next week?', now() - interval '30 days', false, 'fixture/one-off-polly.eml.gz', 300),
  (2, 'policy@pauseai.uk', 'gmail-one-off-3', 't-forward', 'fixture-one-off-vera@example.com', '{}', 'vera.volunteer@example.com', 'Vera Volunteer', 'PauseAI UK <policy@pauseai.uk>', '', '{vera.volunteer@example.com,policy@pauseai.uk}', 'Fwd: My MP''s answer', now() - interval '20 days', false, 'fixture/one-off-volunteer.eml.gz', 300),
  (3, 'joseph@pauseai.uk', 'gmail-one-off-4', 't-room', 'fixture-one-off-office@parliament.uk', '{}', 'sam.office@parliament.uk', 'Sam Office', 'Joseph Example <joseph@pauseai.uk>', '', '{sam.office@parliament.uk,joseph@pauseai.uk}', 'Room booking request', now() - interval '25 days', false, 'fixture/one-off-office.eml.gz', 300);
-- Mail that matched nothing: one reported, one waiting for today's report.
INSERT INTO unmatched_mail (account, gmail_message_id, found_at, reported_at, sender, subject) VALUES
  ('policy@pauseai.uk', 'seed-unmatched-1', now() - interval '3 days', now() - interval '2 days', 'jane.smith@example.com', 'Question about your report'),
  ('policy@pauseai.uk', 'seed-unmatched-2', now() - interval '1 hour', NULL, 'news@example.org', 'This week in AI policy');
-- A politician's own domain.
INSERT INTO politician_domains (domain, notable_person_id)
SELECT 'pollyplaceholder.example', id FROM notable_people WHERE airtable_id = 'recPlaceholder';
-- Her other addresses: one Parliament lists, her office's, and her own Gmail, which staff added.
INSERT INTO politician_addresses (address, notable_person_id, source, added_by)
SELECT address, n.id, source, added_by FROM (VALUES
  ('placeholderp@parliament.uk', 'parliament', NULL),
  ('sam.office@parliament.uk', 'office', NULL),
  ('polly.placeholder.home@gmail.example', 'staff', 'jo@pauseai.uk')
) AS a (address, source, added_by) JOIN notable_people n ON n.airtable_id = 'recPlaceholder';
-- Each thing the send log's list can show: a sign-in, an alert and a report;
-- a refused and a failed send; a bounced email and a complained-of one.
WITH v AS (SELECT nextval(pg_get_serial_sequence('sends', 'id')) AS id, * FROM (
  VALUES
    (now() - interval '2 hours', 'staff-login', 'jo@pauseai.uk', 'sent', 'seed-log-login', 'postmark', 'Confirm sign in to PauseAI UK', 'noreply@pauseai.uk'),
    (now() - interval '3 hours', 'staff-alert', 'notification@pauseai.uk', 'sent', 'seed-log-alert', 'postmark', 'An import was held', 'noreply@pauseai.uk'),
    (now() - interval '4 hours', 'staff-report', 'notification@pauseai.uk', 'sent', 'seed-log-report', 'postmark', 'Emails in policy@ matched no politician', 'noreply@pauseai.uk'),
    (now() - interval '5 hours', 'staff-alert', 'someone.blocked@example.com', 'refused', NULL, 'postmark', 'Refused as this address is blocked', 'noreply@pauseai.uk'),
    (now() - interval '6 hours', 'staff-alert', 'failing@example.com', 'failed', NULL, 'postmark', 'Postmark would not take this', 'noreply@pauseai.uk'),
    (now() - interval '7 hours', 'staff-alert', 'bouncing@example.com', 'sent', 'seed-log-bounced', 'postmark', 'One that bounced', 'noreply@pauseai.uk'),
    (now() - interval '8 hours', 'staff-alert', 'complaining@example.com', 'sent', 'seed-log-complained', 'postmark', 'One marked as spam', 'noreply@pauseai.uk'),
    (now() - interval '9 hours', 'mailing-test', 'jo@pauseai.uk', 'sent', 'seed-log-test', 'postmark', 'Please make the Millennium Dome into a giant pause button', 'jo@pauseai.uk'),
    (now() - interval '10 hours', 'supporter-notice', 'cass.seed@example.com', 'sent', 'seed-log-notice', 'postmark', 'Your letter hasn''t reached your MP', 'write.to@pauseai.uk'),
    (now() - interval '11 hours', 'office-notice', 'polly.placeholder.mp@parliament.uk', 'sent', 'seed-log-office', 'postmark', 'A reply couldn''t be passed on', 'write.to@pauseai.uk')
) AS v0 (at, purpose, address, outcome, message_id, provider, subject, from_address)),
sent AS (INSERT INTO sends (id, at, purpose, address, outcome, message_id, provider, from_address, went_as) OVERRIDING SYSTEM VALUE
  SELECT id, at, purpose, address, outcome, message_id, provider, from_address, 'email' FROM v)
INSERT INTO email_sends (send_id, provider, subject)
SELECT id, provider, subject FROM v;
-- Each blocked its address, as a hard bounce or complaint does, as did an
-- older bounce the refused send's.
WITH problems AS (
  INSERT INTO email_problems (at, address, message_id, kind, reason, can_reset) VALUES
    (now() - interval '20 days', 'someone.blocked@example.com', NULL, 'hard', 'No such mailbox', true),
    (now() - interval '7 hours', 'bouncing@example.com', 'seed-log-bounced', 'hard', 'No such mailbox', true),
    (now() - interval '8 hours', 'complaining@example.com', 'seed-log-complained', 'complaint', 'Marked as spam', false)
  RETURNING id, address
)
INSERT INTO email_blocks (address, problem_id) SELECT address, id FROM problems;
-- Dana's old address bounced, so it's blocked; her other still says yes.
-- (Robin's calendar address bounced too, a broadcast to it, at the end.)
WITH bounced AS (
  INSERT INTO email_problems (at, address, kind, reason, can_reset) VALUES
    (now() - interval '2 days', 'dana.old@example.com', 'hard',
     '550-5.1.1 The email account that you tried to reach does not exist. Please try 550-5.1.1 double-checking the recipient''s email address for typos or 550-5.1.1 unnecessary spaces. For more information, go to 550 5.1.1 https://support.google.com/mail/?p=NoSuchUser 9xyz1234a5b6c-7d890ef1234sor5678901e87.1 - gsmtp',
     true)
  RETURNING id, address
)
INSERT INTO email_blocks (address, problem_id) SELECT address, id FROM bounced;
-- Before that, so its History has more than what blocked it: a bounce a
-- week before, which Jo unblocked as Dana said it was fixed, then a soft
-- bounce, for now, that Postmark tried again.
INSERT INTO email_problems (at, address, kind, reason, can_reset, details) VALUES
  (now() - interval '9 days', 'dana.old@example.com', 'hard', 'No such mailbox', true, '{"type": "HardBounce"}'),
  (now() - interval '5 days', 'dana.old@example.com', 'soft', 'Mailbox full', true, '{"type": "SoftBounce"}');
INSERT INTO audit_log (at, actor, action, details) VALUES
  (now() - interval '8 days', 'jo@pauseai.uk', 'unblock address', '{"address": "dana.old@example.com", "note": "Dana says her mailbox works again"}');
-- Casey's address is on hold in CiviCRM, which the first pull found.
WITH held AS (
  INSERT INTO email_problems (at, address, kind, reason, can_reset, details) VALUES
    (now() - interval '2 days', 'casey.chapter@example.com', 'hold',
     'Usually as its emails to it bounced', true, '{"contactId": 108}')
  RETURNING id, address
)
INSERT INTO email_blocks (address, problem_id) SELECT address, id FROM held;
-- A press of a job still running, which its page says.
INSERT INTO job_presses (job, started_by) VALUES ('tidy-logs', 'jo@pauseai.uk');

-- Broadcasts to supporters, by email and by text, in each state a mailing has:
-- a draft, one scheduled, one sending, one sent and one stopped; and two
-- emails by Postmark, sent, one yesterday with copies still delayed and one
-- whose days ran out with them, and a text whose days ran out while WhatsApp
-- held one of its copies. A text's
-- draft also comes with no template yet, an approved one, new words, new
-- words waiting for WhatsApp's approval, and words it rejected. A text's
-- words are its template's variants', so each has a template: one variant
-- for everyone, or with a condition, a second for those who meet it. After
-- the rest, so no ID above moves.
CREATE FUNCTION pg_temp.seed_words(words text) RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object('type', 'doc', 'content', jsonb_build_array(jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(
    jsonb_build_object('type', 'text', 'text', 'Hi '), jsonb_build_object('type', 'field', 'attrs', jsonb_build_object('field', 'firstName')),
    jsonb_build_object('type', 'text', 'text', ', ' || words)))))
$$;

INSERT INTO whatsapp_template_variants (name, body, status, created_by, approved_at, rejected_at, rejected_reason, created_at, footer)
SELECT t.name, pg_temp.seed_words(t.words), t.status, t.by,
  CASE WHEN t.status = 'approved' THEN now() - t.ago END, CASE WHEN t.status = 'rejected' THEN now() - t.ago END,
  -- WhatsApp's code for why, which the draft and the email put in words (rejectionWords, lib/broadcasts/broadcasts.ts).
  CASE WHEN t.status = 'rejected' THEN 'PROMOTIONAL' END, now() - t.ago - interval '1 day',
  -- Its footer as it went to WhatsApp, WhatsApp's stop line (stopLine, lib/providers.ts).
  'Reply STOP to stop these texts'
FROM (VALUES
  ('The march meets at 11:00 at Parliament Square.', 'the march meets at 11:00 at Parliament Square. Look for the orange flags.', 'approved', 'jo@pauseai.uk', interval '10 days'),
  ('PauseCon room change', 'PauseCon has moved to the Main Hall. Doors still open at 09:30.', 'approved', 'sam@pauseai.uk', interval '12 days'),
  ('Our next event is on Saturday.', 'our next event is on Saturday. Hope to see you there.', 'approved', 'jo@pauseai.uk', interval '40 days'),
  ('We are flyering on Saturday.', 'we are flyering on Saturday. Could you spare an hour?', 'approved', 'jo@pauseai.uk', interval '50 days'),
  ('Local group meetup', 'your local group meets on Thursday. Everyone is welcome.', 'approved', 'jo@pauseai.uk', interval '60 days'),
  ('Thank you for coming.', 'thank you for coming. Here is what happens next.', 'approved', 'sam@pauseai.uk', interval '70 days'),
  ('write_to_your_mp', 'the AI bill has its second reading next week. Could you write to your MP?', 'approved', NULL, interval '80 days'),
  ('Rain on Saturday', 'bring a coat on Saturday: rain is forecast for the afternoon.', 'pending', 'jo@pauseai.uk', interval '2 hours'),
  ('Coach times', 'the coach to the march leaves at 08:00 from outside the library.', 'pending', 'sam@pauseai.uk', interval '3 hours'),
  ('Have you written to your MP?', 'have you written to your MP?', 'rejected', 'jo@pauseai.uk', interval '1 day')
) t (name, words, status, by, ago);

-- Each is a template of one variant, named as the variant is; two get a
-- conditional variant below.
INSERT INTO whatsapp_templates (name, default_variant_id, created_by, created_at)
SELECT v.name, v.id, v.created_by, v.created_at FROM whatsapp_template_variants v ORDER BY v.id;

CREATE TEMP TABLE seed_broadcasts ON COMMIT DROP AS
SELECT nextval(pg_get_serial_sequence('mailings', 'id')) AS id, m.* FROM (VALUES
  ('Events near you this month', 'email', 'draft', NULL::interval, NULL, 'here is what is on near you this month.'),
  ('Stall on Saturday', 'email', 'scheduled', interval '3 days', NULL, 'we will be at the stall on Saturday. Come and say hello.'),
  ('Thank you for marching', 'email', 'sending', interval '-2 hours', NULL, 'thank you for marching with us.'),
  ('PauseCon: the recordings', 'email', 'cancelled', interval '-5 days', NULL, 'the recordings from PauseCon are up.'),
  ('', 'text', 'draft', NULL, NULL, NULL),
  ('Local group meetup', 'text', 'draft', NULL, 'Local group meetup', NULL),
  ('The stall needs a hand on Saturday.', 'text', 'draft', NULL, NULL, 'the stall needs a hand on Saturday.'),
  ('Have you written to your MP?', 'text', 'draft', NULL, 'Have you written to your MP?', NULL),
  ('The march meets at 11:00 at Parliament Square.', 'text', 'scheduled', interval '2 days', 'The march meets at 11:00 at Parliament Square.', NULL),
  ('Rain on Saturday', 'text', 'draft', interval '3 days', 'Rain on Saturday', NULL),
  -- Scheduled before WhatsApp approved its template, which it waits for.
  ('Coach times', 'text', 'scheduled', interval '2 days', 'Coach times', NULL),
  ('Our next event is on Saturday.', 'text', 'sending', interval '-1 hour', 'Our next event is on Saturday.', NULL),
  ('PauseCon room change', 'text', 'sent', interval '-3 days', 'PauseCon room change', NULL),
  ('We are flyering on Saturday.', 'text', 'cancelled', interval '-6 days', 'We are flyering on Saturday.', NULL),
  ('End of summer social', 'email', 'sent', interval '-65 days', NULL, 'join us for an end of summer social in London next Saturday.'),
  ('Volunteer evening', 'email', 'cancelled', interval '-8 days', NULL, 'volunteers meet on Thursday evening to plan the month.'),
  ('Banner drop on Sunday', 'email', 'sent', interval '-1 day', NULL, 'we are dropping a banner on Sunday. Come and hold one end.'),
  ('Leafleting last week', 'email', 'sent', interval '-9 days', NULL, 'thank you to everyone who leafleted last week.'),
  ('Thank you for coming.', 'text', 'cancelled', interval '-9 days', 'Thank you for coming.', NULL),
  -- Done with in the last day, so the list has them under Recent: one all sent, one Jo stopped.
  ('Petition handed in', 'email', 'sent', interval '-3 hours', NULL, 'we handed in the petition this morning. Thank you for signing.'),
  ('Workshop moved to Friday', 'email', 'cancelled', interval '-5 hours', NULL, 'the workshop has moved to Friday.'),
  -- Rolling, each a while after we first saw them (below): a draft; one scheduled, which starts at the next run;
  -- one adding people; and one whose last day has passed.
  ('Welcome to PauseAI UK', 'email', 'draft', NULL, NULL, 'welcome to PauseAI UK. Here is how to get involved.'),
  ('Meet your local group', 'email', 'scheduled', interval '0', NULL, 'your local group meets every month. Here is when.'),
  ('Write to your MP before the vote', 'email', 'sending', interval '-5 days', NULL, 'the vote is close. Could you write to your MP?'),
  ('Thanks for joining the summer push', 'email', 'sent', interval '-40 days', NULL, 'thanks for joining the summer push.')
) m (title, channel, state, due, template, words);
INSERT INTO mailings (id, title, subject, audience, channel, provider, topic, filter, body, created_by, sent_from, from_name, due_at, state, template_id, created_at, opened_at)
  OVERRIDING SYSTEM VALUE
SELECT m.id, m.title, CASE WHEN m.channel = 'email' THEN m.title ELSE '' END, 'supporters', m.channel,
  CASE WHEN m.channel = 'email' THEN 'gmail' ELSE 'whatsapp' END, 'events',
  -- Two with filters besides Consent: near a place, and those who didn't write in a campaign.
  jsonb_build_object('list', 'supporters', 'params',
    jsonb_build_object('contact', m.channel || ':events:yes')
    || CASE m.title
         WHEN 'Stall on Saturday' THEN '{"near": "M1 1AE", "within": "5"}'::jsonb
         WHEN 'Rain on Saturday' THEN '{"campaign": "regulate-letter-pm", "wrote": "no"}'::jsonb
         ELSE '{}'::jsonb
       END),
  -- An email's words are its own; a text's are its template's variants'.
  CASE WHEN m.channel = 'email' THEN pg_temp.seed_words(m.words) ELSE '{"type": "doc", "content": []}'::jsonb END,
  'jo@pauseai.uk', CASE WHEN m.channel = 'email' THEN 'hello@pauseai.uk' ELSE '+447700900000' END, 'PauseAI UK',
  now() + m.due, m.state, t.id, least(now(), now() + m.due) - interval '2 days', now() - interval '1 hour'
FROM seed_broadcasts m LEFT JOIN whatsapp_templates t ON t.name = m.template;
-- Volunteer evening stopped as it hadn't all gone by Gmail in its seven days
-- (sendingStopsAt), so it offers to resume.
UPDATE mailings SET gave_up = true, wait_reason = 'limit', waiting_since = due_at + interval '7 days'
WHERE audience = 'supporters' AND title = 'Volunteer evening';
-- Thank you for coming. stopped the same way, as WhatsApp held its last copy till the days ran out.
UPDATE mailings SET gave_up = true, wait_reason = 'limit', waiting_since = due_at + interval '7 days'
WHERE audience = 'supporters' AND title = 'Thank you for coming.';
UPDATE mailings SET provider = 'postmark' WHERE audience = 'supporters' AND title IN ('Banner drop on Sunday', 'Leafleting last week');
-- The rolling ones' days after we first saw them and last days: the draft with none chosen yet.
UPDATE mailings m SET after_days = r.days, after_what = 'first-seen', ends_at = r.ends, finish_minutes = NULL
FROM (VALUES
  ('Welcome to PauseAI UK', 2, NULL::timestamptz),
  ('Meet your local group', 7, date_trunc('day', now()) + interval '30 days'),
  ('Write to your MP before the vote', 1, date_trunc('day', now()) + interval '20 days'),
  ('Thanks for joining the summer push', 3, date_trunc('day', now()) - interval '2 days')
) r (title, days, ends)
WHERE m.audience = 'supporters' AND m.title = r.title;

-- A picture for the top of a text, made up: a march's banner, drawn.
INSERT INTO text_pictures (id, content, content_type, created_by) VALUES
  ('00000000-0000-4000-8000-000000000001', decode('89504e470d0a1a0a0000000d4948445200000280000001400403000000dee3d03900000030504c5445a6c1d9adc0cfbfbdb69fc3e2c6bbad5b6770b9bebfb3bfc7ccbaa5d2b99dd8b895e87722f39b4affffffdcdee08f9396b1677ac5000000097048597300000b1300000b1301009a9c1800000eaf4944415478daed9a3b6f1b4916858bd01fa022e582e0d8c0fe0382811698b4ed40231130202a920d0596a2d94d1c889e093710390e3770d34a07d8b19c0ab025028e2447a42269226a22ce26abe156d5adaa7ef055d50f52cd3987d55db71fecc7c773abaa5b627f83528901010002200002200480000880000801200002200042003857802b4f515214eec0159414853de5145750121799c24f511217b60207a6284f790a730b4209b5c2537885249b42cc1de79ca10608b98b091332e461f2f4951439470913c5ad4803f289c9450622eef8c8766a1948dc0ad92ef01e90381691b9c44f6a85418e12ddafac994c604a6bea9711d804e4bba74f61a5e41e0402d05c9c56d07340100441d0235089954b6242712992990838bf92a488e256ca3493ec4a2531a13814cdafac1d5846712a94c10a235f80dc243b0ea62096a8251438cb2504364159761fd286da816262abb412c18c401950a7b154894fab6c55a044302b28eb5a885152533ba80923981eb0722015af6ab025049681721ee34bab2591c362be2ae608a606253589055e910369bb068b604a50269266352bad720b6a82e55551104c0924ac0097ec59b425c52a59104c09242c83ab4c0ed422d408a604a492596422a616b22ced49e98c605240065495e844425825d81282a941d88925e940289518912c451ac23282494179d5b02ac989990c2e2ba72251ad72b8147620943285210004400004402819c003288dd81a4c94466b0c1e4ae9c0d5b5d50394e4851dadadad0992a246e01cacb13525d99920700d0e4c1b08532574a05971b40620ae019ff336f0e0e8e8684d547276246a0476019f33ed3c4df0406c406019f036f04869ed080e740d8ea403551fc28bd87220131a814d208b71a0f1a1c08ac02690d2000fd406c8510c0800100001100021005c14c0c3a33d9414453bf0105e4aa44376483ada831289697287500209078aece5652f5430594edc7d3285f7f6ea62a6e798eca6baa0c5c634817a19f5ccfaf09009db1dd26c8f4c289604dc3aeae9350124607bb4462671dda0443dbe26112f56d7d05409c23dd4636beebfbdba01c56859ae0ef3e3411df5d83ac2afcec47ab9754fceea3493fd4c1df5985a4c878a195f60348ad9a32d3210fdb3b0a3a850c76b89a7ae98ed9103c78abe823a5ec71502685278fc9e9042b3370920944400088000088000082507f8024a2338100e5cb058fd09ffa0242eec45fd8948e52798279bb327500af114a6be8416105bc77a4d9d1cb82eb628a8886d62bd661d299c5218c6a41dc6ac43690407c2810b167b817e2085d6e1c0d40e0482b4005f004262bd800391c2000880000801e002015636b8d62b15cc92cc2a15b65ee11837d6798599fb4c3850725c171566ce33e3c00d011433e7d9fa06134d604564345f8599c34c3b50b687328da124920e447fea3c33d898ea8df5680691552453583264954a7543b58388aca3ea86283285752e038a7d14625665956a75a3ca55e19f6a452c219a1109601be2c3d754585541ad4ac26209d18c482e558860956d08aed2811b926d05d18ca82add46fc782722b6c9749626ad124f4453a28a6aef64cb671c4826a5fd104d8bcc928cb903a1a4921664b155154453a31131d33a6a55104d8e36aaa601dcd000a15402400004400004402839c0379b79481d7db3fa66d9958f03df9e5e9e71752edeff051c98bdde76ce8c3ebd5f7213329e6d6f32fd6c9e9e457491f5091ed56733eb36b0dab83c8be9d3bf36975655eec06cf5f7117e9ce0bf9797e066c66d60630c3fe1c1256e038f37333cdaf1587e9ce0f192faeff898bde1f7c6a74ccaf187b309fa98d5291e59a90a071e6776bc9fce26eaf39212dc643c83b3f25fe36c8a4e8e970fdeb14861e9c04cb4f9611ac08fc7cb274e70939930f5e7edd954bd5f360392ef38c08c0c38a9070e7ae2a51433063c4e397d7736439f978bdc1b513615c0391870592d9819c0b76733f51e00a7e8c36c801f0130950197d3825901fcd106e07f961260837f4e744950cb68761742dd4863893e448089d0a891a03eb1ce6091c3cbc32f9cc2278d340e14c18f76007f5da2dc6d1036d66834741e26ab65706907f0536379246e9b4f4c515096b2ae83665314cb0ce6397c12fb66c6a57dda116a9f1ce77c228381699a1aabd2ace54062f54fb6003fe76a8a76c7a83d2f23b29384fe8de8832dc08f637e816cd468bc3ded8474f1fe642e62c9bed68cf2bcb405f8a99997134e5a9d98fc3939906e29d5afd03ab3969f971346f8cd8920136e1210a9b22dd1e59fec017e713b8f756976c6289f534541b0269ddff19ba188cf7fb607f86b4efc4ec701bcc89d5fb3c95358a8d174d289891ae29b1fec017e6ce6a2779db1fad2cc59274d96a8090cba0281d0be0fc9ab1779db99203fe73eb8d960297f0269dd3307e56284d349002ff2b66093a53771b3e502d0cfe1265a9d89f2f30798aef1960d900bc02f3934e4a793015e3473ee4558162db81bc0791a307f0b6601f0671780bfceb1059c472b9805c00f2e007318c774a60a00138e01b53e3f7e80972e003f65de029e4e0778913b403ff1a7950ca09fe9a7d59921719d797d04c054fc5a5c4ee3683e92ce96dfac0ce6cf7339f2f37dd64a7ef17e8b2ce808305b82fee92c8017f93ad0e7045bc92679fd5cae0e6cb5b29bfc6667a69ae21ef3995a2d26afa39560f27dba0b5707263cddf88997d900a547046b3fdb49526032f05b66857ddc5272746092534d8efd77b3015ec8cb94bb37db4d3fbb5884aca57ece24a20c76ee4402f619e8d402205d670e12294c264aa3b61bc076daf3454f6e03b0ddca49c281ea3a927edfbd1389e04b7f6b1d0bf9f9a9cdf83d88a22ac7425f757760ec08294adb0a60bb955369f9acedb7dbe24242ab6d62b546de83db9348abdd6ec78ea02e21497c6a03f04b047946b1ba7cee409ff819f916b19284e1bb01940e8c1f53ac7188652597df59018c5c732b9b580160842edc30b5430dd3a438dc083a3a9000987385ce691f9bd0ce8117e146ab9d4dacdb70e1c038d860c99f1047e5f63aab25ad1f1c3538a7436c423b80e19bf3b389b5d8283567b9018c7cd56fa79433c0acc53238460a80a9d5b1d2230778ea02f06211005b8f1be0bbc501f497c2814ecf726da43000660ef0d271180880c9bbe18f000880d9033c5dd828664900b617d6872c0bc0cb45f5218f00a09785b66c01fee265acffd9f0fbeae527007c14003d5b80995ffff73600cf1f3fc0ad0519100001d02987b3bffe9a0dc001004e960d40af0000b71693c1cb03d05b90016dc6315f0b01706b3106b4e945ce0b01d05b8c019708e0d6420c68d3087a00f89700388b604efc66e7f07951007a0b68016d86d283c200dc5a840167e7b0571880de220c383387cf0b04706b11069c95c38302019c4cf0973cef6191199c31c0490473e5373d87cf8b05d09b770338d3825ec1007a0be037cd82e78503e8cd9fdf340b7ac503186f077fc99fdf640b9e17116004e13cf04db1a0574c802691e7846fe25870505c80f3d6f78b49e0e50138eed5fe570f005335831e00a622e801609a2cfeea01609abe78e001602284d2855f07f33be392019cbf0010000110000110024000044000840010000110002100044000044008000110000170aa6ac3fc2f6f1ee7c81ae0cebdd06faf82a55b19fde3fe7e9757cfefefefe4adf5bbdd6e4feef5f29ef47be828cfcc728d4766b5d86da0b7df05eb28a2031d0ef4de7f8873dcd1debfa96fdd3d7e805dd2b55c7ae0d18d8cf8cdecd2e66bcd8feb8ab684be111ce51b01e491592d7695bfc7b6c06fb6770766abd02eedfc272df1c33c533bef444ff2b80112b7be011305f8d09d0e506e1f0ff0466f2780cfc49eaf23004364e930c504286fdb043180fd19007f30be1a01f84d07c4695b1f263810f1dc2f30c07b792bb7ca1e0422025050b97b55ef4f04d8edea641d01d8d5eeea055e35ad44ef5ef394bbdcfdf1b28800af89dc95b6e3ed08407d277f2880b7f1ded3d8730c407e98e701c07e24bc95adeb8d72e6efb2b52d2440914037d21ef70a441ce05598caebd183f4d4cd8e02bc5279db535eedf50393bf96e7bca64640b585c50448b7c131d6d5454f051877200774ab6e3a0eb02f7e987dc1b7a7fa90eb7dd5f1d281b6e984ddd0518b08906e83df454d5d7c1ce0b73095ddd8410412e5ab38c00771386eef80c9cd76d04a10c01bfada6e91013e88db90f0148808c06766144d5b7e1f720dbc30a8c1037d210ef0bf7c135ff74a31e17bddee0463264ae12b6a25bd304071863f0b045036e5cfc54c25d8482f6c10ea5ef836dc87f48493aec6001c724a3b81b1c5d19f05ad047522b7d48a860176c774f58f16e0b7e1f0a56cec25830733da1b1d07de8c072889285fc5010ef8d887a7b10628b7aa5df430a6e7151ca079a212f9a5414401ee84a08d02dc36f93f06e083e8356e82ad3d2fd44a9847b9ed702b5b4c80fac6540b1e05a81f54afc70294e0bd60cc1c01288730b73563b46bbd7fc4d64be0c05d8d80e63180f4aa443a87077775ae41ac5fa6f908404963a0006eeb61e155ec97180128cef0b24800ffe985bc371805a810ee8e1b0712d87db97e04a07cccd309beaf7b0c65e5bb97ea697927de0b176918d3536392a039bc3598b643f750eb869c167e19d80dbdd11905d81787a8991f277803d3574daea0ffccbce42ae838d00bbdb3ead2c383067813192f8f71e04eb8c51a0528bb7502580b1ab7811e07d2c35eade84f2291174aaaa1bfd2036cf17c1a0118756000be3b0ee08e1cee4926a1dec1fc120f269faf8b0eb01b06f1406d539f9e13be0d229dc56dfc412ef0d528c09a9af5d44b05f366911ca85abf07fd2cb75f588035d5f7d5bbca37fc89ed25dd165f381c0ef74de6f5eeef437ffad0dfeb2babc5007ac3a11e000ab7893de9dd4fdff43abbca9caf86bca72a2cc09dd0dbfcd7a1e6ca53eff3426d7ff00a3b3cf2d38d5d1ca079da13efac5e0739aade8bf5a3839ae20234fd05357ffba1bf9544fe7012fd53466808b7adbadbc900a3effd555ba01ac1e78507b8af5ffa052f9804a64178a03218e340035edef73480c13699b67d3386ee86fba2c20234bdeb73ba7e49ad47ab6a3f040b71800f1a7c4d3d724c0418f9b16e35c09af6e59ffa072b14c0691ad687a17f1aa8e7fe6f03b5e1ab21fe37c6c3ffc64000088000088010000220000220048000088000080120000220004200985aff07eb669db4a9e9f59b0000000049454e44ae426082', 'hex'), 'image/png', 'jo@pauseai.uk');

-- The stall's text is new words, on a template still being written, its
-- variants drafts: a map of where the stall is in its header, and a reply
-- button; and a conditional variant, for those who went to the London
-- march, thanking them first, with the march's picture in its header.
WITH first AS (
  INSERT INTO whatsapp_template_variants (body, status, created_by, header, buttons)
  VALUES (pg_temp.seed_words('the stall needs a hand on Saturday.'), 'draft', 'jo@pauseai.uk', 'location',
    '[{"text": "I can help"}]')
  RETURNING id
), second AS (
  INSERT INTO whatsapp_template_variants (body, status, created_by, header, buttons)
  VALUES (pg_temp.seed_words('thank you for marching in London. The stall needs a hand on Saturday.'), 'draft',
    'jo@pauseai.uk', 'image', '[{"text": "I can help"}]')
  RETURNING id
), template AS (
  INSERT INTO whatsapp_templates (name, condition, default_variant_id, conditional_variant_id, created_by)
  SELECT 'The stall needs a hand on Saturday.', 'event:evt-fixture-past-london-march', first.id, second.id, 'jo@pauseai.uk'
  FROM first, second
  RETURNING id
)
UPDATE mailings m SET template_id = template.id FROM template
WHERE m.audience = 'supporters' AND m.title = 'The stall needs a hand on Saturday.';
INSERT INTO broadcast_headers (mailing_id, variant, place, picture_id)
SELECT m.id, h.variant, h.place, h.picture_id
FROM mailings m, (VALUES
  ('default', '{"name": "Piccadilly Gardens", "address": "Manchester M1 1RG", "latitude": 53.4808, "longitude": -2.2372}'::jsonb, NULL::uuid),
  ('conditional', NULL, '00000000-0000-4000-8000-000000000001')
) h (variant, place, picture_id)
WHERE m.audience = 'supporters' AND m.title = 'The stall needs a hand on Saturday.';

-- The flyering text's template has two approved variants: one for everyone
-- else, and one thanking those who went to the London march.
WITH variant AS (
  INSERT INTO whatsapp_template_variants (name, body, status, created_by, approved_at, created_at, footer)
  VALUES ('We are flyering on Saturday, for those who registered for “PauseAI London March”',
    pg_temp.seed_words('thank you for marching. We are flyering on Saturday. Could you spare an hour?'), 'approved',
    'jo@pauseai.uk', now() - interval '50 days', now() - interval '51 days', 'Reply STOP to stop these texts')
  RETURNING id
)
UPDATE whatsapp_templates t SET condition = 'event:evt-fixture-past-london-march', conditional_variant_id = variant.id
FROM variant WHERE t.name = 'We are flyering on Saturday.';

-- Texts with what a text can have, as they went to WhatsApp and went out:
-- the scheduled march text, a map of where to meet and two reply buttons;
-- the sent PauseCon change, the march's picture and a link button; and the
-- one sending now, a conditional variant for those who went to the London
-- march.
UPDATE whatsapp_template_variants SET header = 'location', buttons = '[{"text": "I''m coming"}, {"text": "Can''t make it"}]'
WHERE name = 'The march meets at 11:00 at Parliament Square.';
INSERT INTO broadcast_headers (mailing_id, variant, place)
SELECT id, 'default',
  '{"name": "Parliament Square, by the statues", "address": "Westminster, London SW1P 3BD", "latitude": 51.5005, "longitude": -0.1268}'
FROM mailings WHERE audience = 'supporters' AND title = 'The march meets at 11:00 at Parliament Square.';
UPDATE whatsapp_template_variants SET header = 'image', buttons = '[{"text": "The new room", "url": "https://pauseai.uk/pausecon"}]'
WHERE name = 'PauseCon room change';
INSERT INTO broadcast_headers (mailing_id, variant, picture_id)
SELECT id, 'default', '00000000-0000-4000-8000-000000000001'
FROM mailings WHERE audience = 'supporters' AND title = 'PauseCon room change';
WITH variant AS (
  INSERT INTO whatsapp_template_variants (name, body, status, created_by, approved_at, created_at, footer)
  VALUES ('Our next event is on Saturday, for those who registered for “PauseAI London March”',
    pg_temp.seed_words('thank you for marching. Our next event is on Saturday, and we would love you there.'), 'approved',
    'jo@pauseai.uk', now() - interval '40 days', now() - interval '41 days', 'Reply STOP to stop these texts')
  RETURNING id
)
UPDATE whatsapp_templates t SET condition = 'event:evt-fixture-past-london-march', conditional_variant_id = variant.id
FROM variant WHERE t.name = 'Our next event is on Saturday.';

-- Each copy of those sent, sending or stopped, as sending left it: one for
-- each supporter the broadcast's Consent found when it went, at their
-- address or number that said yes. Every way one can go: delivered, a text
-- also read, sent with no word back yet, failed (an email refused by Gmail
-- as it was sent, a text reported by WhatsApp after), bounced, skipped for each
-- reason, and never sent, as the broadcast was stopped first. Each agrees
-- with the supporter's own page: Robin's calendar address bounced on Events
-- this month, which blocked it, so the PauseCon email skipped it; Tom
-- unsubscribed after two emails were written and before each went, and
-- his number has PauseAI Global's "Do not SMS", so the flyering text
-- skipped it;
-- Grace no longer follows the calendar; Li's number isn't on WhatsApp; and
-- Pat and Robin, whom PauseCon room change reached, replied "stop" two
-- hours later (below), stopping event texts, and Jane answered it. Erin had the summer social
-- before she unsubscribed and was erased. Volunteer evening reached two
-- before it stopped, and never the other two. Scheduled broadcasts have no
-- copies, as sending finds who they go to. Events this month's first, so
-- its first copy is 1.
CREATE TEMP TABLE seed_copies ON COMMIT DROP AS
SELECT nextval(pg_get_serial_sequence('broadcast_messages', 'id')) AS id, c.* FROM (
  SELECT m.id AS mailing_id, m.channel, m.due_at, k.supporter_id, c.luma_user, c.status, c.reason, c.report, c.was_read, c.stopped,
    -- An email failing is Gmail refusing it as it was sent; a text's failing, WhatsApp's report after.
    m.channel = 'email' AND c.status = 'failed' AND c.report = 'failed' AS refused
  FROM (SELECT v.*, row_number() OVER () AS n FROM (VALUES
    ('Events this month', 'usr-fixture-1', 'delivered', NULL, 'delivered', false, false),
    ('Events this month', 'usr-fixture-3', 'delivered', NULL, 'delivered', false, false),
    ('Events this month', 'usr-fixture-6', 'delivered', NULL, 'delivered', false, false),
    ('Events this month', 'usr-seed-10', 'delivered', NULL, 'delivered', false, false),
    ('Events this month', 'usr-seed-12', 'delivered', NULL, 'delivered', false, false),
    ('Events this month', 'usr-seed-22', 'failed', NULL, 'bounced', false, false),
    ('Events this month', 'usr-seed-9', 'skipped', 'unsubscribed', NULL, false, false),
    ('Thank you for marching', 'usr-fixture-1', 'delivered', NULL, 'delivered', false, false),
    ('Thank you for marching', 'usr-fixture-3', 'delivered', NULL, 'delivered', false, false),
    ('Thank you for marching', 'usr-fixture-6', 'sent', NULL, NULL, false, false),
    ('Thank you for marching', 'usr-seed-18', 'sent', NULL, NULL, false, false),
    ('Thank you for marching', 'usr-seed-10', 'scheduled', NULL, NULL, false, false),
    ('Thank you for marching', 'usr-seed-7', 'scheduled', NULL, NULL, false, false),
    ('Thank you for marching', 'usr-seed-8', 'scheduled', NULL, NULL, false, false),
    ('PauseCon: the recordings', 'usr-fixture-1', 'delivered', NULL, 'delivered', false, false),
    ('PauseCon: the recordings', 'usr-fixture-3', 'delivered', NULL, 'delivered', false, false),
    ('PauseCon: the recordings', 'usr-fixture-6', 'failed', NULL, 'failed', false, false),
    ('PauseCon: the recordings', 'usr-seed-22', 'skipped', 'blocked', NULL, false, false),
    ('PauseCon: the recordings', 'usr-seed-9', 'skipped', 'unsubscribed', NULL, false, false),
    ('PauseCon: the recordings', 'usr-seed-11', 'skipped', 'no-permission', NULL, false, false),
    ('PauseCon: the recordings', 'usr-seed-10', 'cancelled', NULL, NULL, false, false),
    ('PauseCon: the recordings', 'usr-seed-12', 'cancelled', NULL, NULL, false, false),
    ('PauseCon: the recordings', 'usr-seed-18', 'cancelled', NULL, NULL, false, false),
    ('Our next event is on Saturday.', 'usr-fixture-1', 'delivered', NULL, 'delivered', true, false),
    ('Our next event is on Saturday.', 'usr-seed-7', 'delivered', NULL, 'delivered', false, false),
    -- Robin pressed Stop on PauseCon room change days before, so this one skips them.
    ('Our next event is on Saturday.', 'usr-seed-22', 'skipped', 'unsubscribed', NULL, false, false),
    ('Our next event is on Saturday.', 'usr-seed-10', 'scheduled', NULL, NULL, false, false),
    ('PauseCon room change', 'usr-fixture-1', 'delivered', NULL, 'delivered', true, false),
    ('PauseCon room change', 'usr-seed-22', 'delivered', NULL, 'delivered', true, true),
    ('PauseCon room change', 'usr-fixture-5', 'delivered', NULL, 'delivered', false, true),
    ('PauseCon room change', 'usr-seed-12', 'failed', NULL, 'failed', false, false),
    ('PauseCon room change', 'usr-seed-10', 'skipped', 'unreachable', NULL, false, false),
    ('We are flyering on Saturday.', 'usr-fixture-1', 'delivered', NULL, 'delivered', true, false),
    ('We are flyering on Saturday.', 'usr-seed-22', 'failed', NULL, 'failed', false, false),
    ('We are flyering on Saturday.', 'usr-seed-9', 'skipped', 'no-permission', NULL, false, false),
    ('We are flyering on Saturday.', 'usr-seed-10', 'cancelled', NULL, NULL, false, false),
    ('We are flyering on Saturday.', 'usr-seed-12', 'cancelled', NULL, NULL, false, false),
    ('End of summer social', 'usr-fixture-6', 'delivered', NULL, 'delivered', false, false),
    ('End of summer social', 'usr-seed-9', 'delivered', NULL, 'delivered', false, false),
    ('End of summer social', 'usr-seed-20', 'delivered', NULL, 'delivered', false, false),
    ('Volunteer evening', 'usr-fixture-1', 'delivered', NULL, 'delivered', false, false),
    ('Volunteer evening', 'usr-fixture-3', 'delivered', NULL, 'delivered', false, false),
    ('Volunteer evening', 'usr-seed-10', 'cancelled', NULL, NULL, false, false),
    ('Volunteer evening', 'usr-seed-12', 'cancelled', NULL, NULL, false, false),
    -- Last, so no copy above moves: Thank you for marching, still sending,
    -- has already failed one and skipped Grace, who no longer follows the
    -- calendar, so the list shows them under its bar.
    ('Thank you for marching', 'usr-seed-12', 'failed', NULL, 'failed', false, false),
    ('Thank you for marching', 'usr-seed-11', 'skipped', 'no-permission', NULL, false, false),
    -- Omar's, after the rest for the same reason, whose reply Jo answered and WhatsApp couldn't deliver.
    ('PauseCon room change', 'usr-seed-7', 'delivered', NULL, 'delivered', true, false),
    -- By Postmark, after the rest: one delivered, one Postmark soft-bounced and is trying again, and one it took and
    -- has said nothing of, delayed a day; the same, nine days on, so its seven days have run out.
    ('Banner drop on Sunday', 'usr-fixture-1', 'delivered', NULL, 'delivered', false, false),
    ('Banner drop on Sunday', 'usr-fixture-3', 'sent', NULL, 'soft-bounced', false, false),
    ('Banner drop on Sunday', 'usr-fixture-6', 'sent', NULL, NULL, false, false),
    ('Leafleting last week', 'usr-fixture-1', 'delivered', NULL, 'delivered', false, false),
    ('Leafleting last week', 'usr-fixture-3', 'sent', NULL, 'soft-bounced', false, false),
    ('Leafleting last week', 'usr-fixture-6', 'sent', NULL, NULL, false, false),
    -- A text delivered, and one WhatsApp held till its days ran out, so it was cancelled.
    ('Thank you for coming.', 'usr-fixture-1', 'delivered', NULL, 'delivered', false, false),
    ('Thank you for coming.', 'usr-seed-10', 'cancelled', NULL, NULL, false, false),
    -- Those done with in the last day: Petition handed in all delivered; Workshop moved to Friday reached two
    -- before Jo stopped it, and never the other three.
    ('Petition handed in', 'usr-fixture-1', 'delivered', NULL, 'delivered', false, false),
    ('Petition handed in', 'usr-fixture-3', 'delivered', NULL, 'delivered', false, false),
    ('Petition handed in', 'usr-fixture-6', 'delivered', NULL, 'delivered', false, false),
    ('Workshop moved to Friday', 'usr-fixture-1', 'delivered', NULL, 'delivered', false, false),
    ('Workshop moved to Friday', 'usr-fixture-3', 'delivered', NULL, 'delivered', false, false),
    ('Workshop moved to Friday', 'usr-seed-10', 'cancelled', NULL, NULL, false, false),
    ('Workshop moved to Friday', 'usr-seed-12', 'cancelled', NULL, NULL, false, false),
    ('Workshop moved to Friday', 'usr-seed-18', 'cancelled', NULL, NULL, false, false),
    -- The rolling ones: one adding people has reached three, one failed, and has one to go; the one ended reached
    -- four.
    ('Write to your MP before the vote', 'usr-fixture-1', 'delivered', NULL, 'delivered', false, false),
    ('Write to your MP before the vote', 'usr-fixture-3', 'delivered', NULL, 'delivered', false, false),
    ('Write to your MP before the vote', 'usr-fixture-6', 'sent', NULL, NULL, false, false),
    ('Write to your MP before the vote', 'usr-seed-12', 'failed', NULL, 'failed', false, false),
    ('Write to your MP before the vote', 'usr-seed-10', 'scheduled', NULL, NULL, false, false),
    ('Thanks for joining the summer push', 'usr-fixture-1', 'delivered', NULL, 'delivered', false, false),
    ('Thanks for joining the summer push', 'usr-fixture-3', 'delivered', NULL, 'delivered', false, false),
    ('Thanks for joining the summer push', 'usr-fixture-6', 'delivered', NULL, 'delivered', false, false),
    ('Thanks for joining the summer push', 'usr-seed-18', 'delivered', NULL, 'delivered', false, false)
  ) v (title, luma_user, status, reason, report, was_read, stopped)) c
  JOIN mailings m ON m.audience = 'supporters' AND m.title = c.title
  LEFT JOIN supporter_links k ON k.luma_user_id = c.luma_user
  ORDER BY c.n
) c;
-- Each with the merge values sending gives it (recipientValues in
-- lib/broadcasts/recipients.server.ts): their name and first name, and the
-- campaigns they wrote in and events they registered for. Erin's, since
-- she was erased, keeps only that it went.
INSERT INTO broadcast_messages (id, mailing_id, supporter_id, address, status, merge_values, skip_reason, sent_at) OVERRIDING SYSTEM VALUE
SELECT c.id, c.mailing_id, c.supporter_id,
  CASE WHEN c.channel = 'email' THEN (SELECT email FROM luma_people WHERE user_id = c.luma_user)
    ELSE (SELECT g.phone FROM luma_guests g WHERE g.user_id = c.luma_user AND g.phone IS NOT NULL ORDER BY g.registered_at DESC LIMIT 1) END,
  c.status,
  CASE WHEN c.supporter_id IS NOT NULL THEN jsonb_build_object('name', s.name, 'place', (SELECT place FROM supporter_place WHERE supporter_id = c.supporter_id),
    'values', jsonb_build_object('firstName', split_part(s.name, ' ', 1), 'name', s.name),
    'meets', '["has:firstName", "has:name"]'::jsonb || coalesce((
      SELECT jsonb_agg(part ORDER BY part DESC) FROM (
        SELECT 'wrote:' || l.campaign AS part FROM supporter_links k JOIN letters_from_supporters l ON l.entry_id = k.form_entry_id WHERE k.supporter_id = c.supporter_id
        UNION SELECT 'event:' || g.event_id FROM supporter_links k JOIN luma_guests g ON g.user_id = k.luma_user_id
          WHERE k.supporter_id = c.supporter_id AND g.approval_status <> 'declined') parts), '[]'::jsonb)) END,
  c.reason, CASE WHEN c.status IN ('sent', 'delivered', 'failed') AND NOT c.refused THEN c.due_at END
FROM seed_copies c LEFT JOIN supporters_summary s ON s.id = c.supporter_id;
-- Each copy's send, from the broadcast's sender, with its provider's ID; an
-- email Gmail refused failed as it was sent, and never went. An email's send
-- has its subject, and Gmail's the mailbox it went from.
WITH went AS (
  INSERT INTO sends (at, purpose, provider, went_as, from_address, address, outcome, message_id, broadcast_message_id)
  SELECT s.due_at, 'broadcast', m.provider, CASE m.channel WHEN 'text' THEN 'whatsapp' ELSE 'email' END, m.sent_from,
    c.address, CASE WHEN s.refused THEN 'failed' ELSE 'sent' END,
    CASE WHEN NOT s.refused THEN 'seed-broadcast-' || c.id END, c.id
  FROM seed_copies s JOIN broadcast_messages c USING (id) JOIN mailings m ON m.id = s.mailing_id
  WHERE s.status IN ('sent', 'delivered', 'failed')
  RETURNING id, provider, went_as, from_address, broadcast_message_id
)
INSERT INTO email_sends (send_id, provider, subject, sender)
SELECT w.id, w.provider, m.subject, CASE WHEN w.provider = 'gmail' THEN w.from_address END
FROM went w JOIN broadcast_messages c ON c.id = w.broadcast_message_id JOIN mailings m ON m.id = c.mailing_id
WHERE w.went_as = 'email';
-- What each provider reported of each send: delivered, failed or bounced a
-- minute after sending, read twenty minutes after, with why each failed or
-- bounced, as its provider said it: Postmark's bounce and soft bounce,
-- WhatsApp's error, Gmail's refusal. Pat's stop two hours after is the
-- copy's own.
INSERT INTO send_events (send_id, at, kind, details)
SELECT x.id, c.due_at + CASE WHEN c.refused THEN interval '0' ELSE interval '1 minute' END, c.report,
  CASE WHEN c.report = 'bounced' THEN '{"reason": "No such mailbox"}'::jsonb
    WHEN c.report = 'soft-bounced' THEN '{"reason": "Mailbox full"}'::jsonb
    WHEN c.report = 'delivered' THEN '{}'::jsonb
    WHEN c.channel = 'text' THEN '{"code": 131000, "title": "Something went wrong"}'::jsonb
    ELSE '{"reason": "Recipient address rejected"}'::jsonb END
FROM seed_copies c JOIN sends x ON x.broadcast_message_id = c.id WHERE c.report IS NOT NULL
UNION ALL SELECT x.id, c.due_at + interval '20 minutes', 'read', '{}'
  FROM seed_copies c JOIN sends x ON x.broadcast_message_id = c.id WHERE c.was_read;
INSERT INTO broadcast_message_events (message_id, at, kind)
SELECT id, due_at + interval '2 hours', 'opted-out' FROM seed_copies WHERE stopped;
-- Copies WhatsApp held, as the person had had enough marketing messages
-- lately (holdCopy): Our next event is on Saturday.'s last, till this
-- evening, so all that text has left is held; and Thank you for coming.'s,
-- held till after its days ran out.
UPDATE broadcast_messages c SET not_before = CASE m.title WHEN 'Thank you for coming.' THEN m.due_at + interval '7 days' ELSE now() + interval '6 hours' END
FROM seed_copies s JOIN mailings m ON m.id = s.mailing_id
WHERE s.id = c.id AND s.luma_user = 'usr-seed-10' AND m.title IN ('Our next event is on Saturday.', 'Thank you for coming.');
-- The number WhatsApp said isn't on it, which texts skip from then on.
INSERT INTO unreachable_numbers (provider, number, at, message_id)
SELECT 'whatsapp', coalesce(c.address, '+447700900099'), s.due_at, c.id
FROM broadcast_messages c JOIN seed_copies s USING (id) WHERE s.reason = 'unreachable';
-- Robin's bounce, which blocked the address.
WITH bounced AS (
  INSERT INTO email_problems (at, address, message_id, kind, reason, can_reset, details)
  SELECT s.due_at + interval '1 minute', c.address, 'seed-broadcast-' || c.id, 'hard', 'No such mailbox', true, '{"type": "HardBounce"}'
  FROM broadcast_messages c JOIN seed_copies s USING (id) WHERE s.report = 'bounced'
  RETURNING id, address
)
INSERT INTO email_blocks (address, problem_id) SELECT address, id FROM bounced;

-- Each copy's unsubscribe link (its token's hash) and the Message-ID it went with, as sending
-- gives them, and the topic it went under. Jane's copy of Thank you for
-- marching has a link the public pages open (tests/routes.ts).
UPDATE broadcast_messages c SET link_token_hash = encode(sha256(convert_to(CASE WHEN c.id = (
    SELECT s.id FROM seed_copies s JOIN mailings m ON m.id = s.mailing_id
    WHERE m.title = 'Thank you for marching' AND s.luma_user = 'usr-fixture-1')
  THEN 'seed-unsubscribe-jane' ELSE 'seed-link-' || c.id END, 'UTF8')), 'hex'),
  rfc_message_id = 'seed-copy-' || c.id || '@pauseai.uk', topics = ARRAY[m.topic]
FROM mailings m WHERE m.id = c.mailing_id;
-- Replies, read from hello@: Alex asking to stop, waiting for staff; Fay's
-- automatic reply; and Jane's thanks, which Jo answered.
INSERT INTO broadcast_replies (message_id, received_at, from_address, subject, account, gmail_message_id,
  gmail_thread_id, rfc_message_id, blob_key, automatic, outcome, dealt_by, dealt_at)
SELECT s.id, s.due_at + r.after, l.email, r.subject, 'hello@pauseai.uk', r.gmail, r.gmail,
  'fixture-' || r.file || '@example.com', 'fixture/' || r.file || '.eml.gz',
  r.automatic, r.outcome, r.dealt_by, CASE WHEN r.outcome IS NOT NULL THEN s.due_at + r.after + interval '1 hour' END
FROM (VALUES
  ('Events this month', 'usr-fixture-3', interval '2 hours', 'Re: Events this month', 'seed-reply-stop', 'broadcast-reply-stop', false, NULL, NULL),
  ('Events this month', 'usr-fixture-6', interval '1 minute', 'Automatic reply: Events this month', 'seed-reply-away', 'broadcast-reply-away', true, NULL, NULL),
  ('Thank you for marching', 'usr-fixture-1', interval '50 minutes', 'Re: Thank you for marching', 'seed-reply-thanks', 'broadcast-reply-thanks', false, 'answered', 'jo@pauseai.uk')
) r (title, luma_user, after, subject, gmail, file, automatic, outcome, dealt_by)
JOIN mailings m ON m.audience = 'supporters' AND m.title = r.title
JOIN seed_copies s ON s.mailing_id = m.id AND s.luma_user = r.luma_user
JOIN luma_people l ON l.user_id = r.luma_user;
-- Replies to texts, by WhatsApp: their words, as its webhook gave them.
-- Jane's to PauseCon room change is days old, so WhatsApp takes no answer
-- now; the one to Our next event is on Saturday came 40 minutes ago, so
-- staff can answer it. Jane's to Our next event is on Saturday and Omar's
-- to PauseCon room change, Jo answered (below).
INSERT INTO broadcast_replies (message_id, received_at, from_address, subject, provider_message_id, body, automatic)
SELECT s.id, s.due_at + r.after, c.address, '', r.id, r.words, false
FROM (VALUES
  ('PauseCon room change', 'usr-fixture-1', interval '30 minutes', 'seed-text-reply', 'Thanks! Is it still the same building?'),
  ('Our next event is on Saturday.', 'usr-seed-7', interval '20 minutes', 'seed-text-reply-recent', 'Can I bring my kids along?'),
  ('Our next event is on Saturday.', 'usr-fixture-1', interval '10 minutes', 'seed-text-reply-read', 'Is it the same place as last time?'),
  ('PauseCon room change', 'usr-seed-7', interval '15 minutes', 'seed-text-reply-failed', 'Which hall is the Main Hall?')
) r (title, luma_user, after, id, words)
JOIN mailings m ON m.title = r.title AND m.channel = 'text'
JOIN seed_copies s ON s.mailing_id = m.id AND s.luma_user = r.luma_user
JOIN broadcast_messages c ON c.id = s.id;
INSERT INTO broadcast_message_events (message_id, at, kind)
SELECT message_id, received_at, 'replied' FROM broadcast_replies WHERE NOT automatic;
-- Two hours after PauseCon room change came, Robin and Pat replied
-- "stop", as its footer says, which recordWhatsAppStop keeps
-- (lib/broadcasts/whatsapp-stops.server.ts): the text's topic, events, stopped for
-- the number, from WhatsApp. Their other text topics stay open, so
-- nothing goes to CiviCRM.
INSERT INTO opt_outs (address, list, way, source, source_ref, unsubscribed_at, message_id)
SELECT c.address, 'events', 'text', 'whatsapp', 'reply seed-text-stop-' || w.luma_user || ' events',
  s.due_at + interval '2 hours', c.id
FROM (VALUES ('usr-seed-22'), ('usr-fixture-5')) w (luma_user)
JOIN seed_copies s ON s.luma_user = w.luma_user JOIN mailings m ON m.id = s.mailing_id JOIN broadcast_messages c ON c.id = s.id
WHERE m.title = 'PauseCon room change';
-- Each stop is kept as a reply to the text, recorded as an opt-out by the
-- site (SITE_ACTOR, lib/broadcasts/broadcasts.ts), and answered (whatsapp-webhooks.ts):
-- what it stopped, with a link to the number's contact preferences.
INSERT INTO broadcast_replies (message_id, received_at, from_address, subject, provider_message_id, body, automatic,
  outcome, dealt_by, dealt_at)
SELECT o.message_id, o.unsubscribed_at, o.address, '', split_part(o.source_ref, ' ', 2), 'STOP', false, 'opted-out',
  'pauseai.uk', o.unsubscribed_at
FROM opt_outs o WHERE o.source_ref LIKE 'reply seed-text-stop-%';
INSERT INTO broadcast_answers (reply_id, draft_id, sent_by, body, status, created_at, sent_at)
SELECT r.id, gen_random_uuid(), 'pauseai.uk',
  jsonb_build_object('type', 'doc', 'content', jsonb_build_array(jsonb_build_object('type', 'paragraph', 'content',
    jsonb_build_array(jsonb_build_object('type', 'text', 'text',
      'You won''t get any more event texts from PauseAI UK. To change what we send you: https://pauseai.uk/contact-preferences/seed-stop-' || r.id))))),
  'sent', r.received_at, r.received_at
FROM broadcast_replies r WHERE r.provider_message_id LIKE 'seed-text-stop-%';
INSERT INTO broadcast_answers (reply_id, draft_id, sent_by, body, status, created_at, sent_at, gmail_message_id,
  rfc_message_id)
SELECT id, '00000000-0000-4000-8000-000000000001', dealt_by,
  '{"type": "doc", "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Thank you for coming, Jane! The next march is on 6 December."}]}]}',
  'sent', dealt_at, dealt_at, 'seed-answer-thanks', 'seed-answer-thanks@pauseai.uk'
FROM broadcast_replies WHERE gmail_message_id = 'seed-reply-thanks';
-- Jo answered two replies to texts ten minutes after each came, by
-- WhatsApp: Jane's, which WhatsApp delivered and she read; and Omar's,
-- which WhatsApp then said it couldn't deliver, so his reply is back for
-- staff to check, though it's too old for WhatsApp to take another.
UPDATE broadcast_replies SET outcome = 'answered', dealt_by = 'jo@pauseai.uk', dealt_at = received_at + interval '10 minutes'
WHERE provider_message_id IN ('seed-text-reply-read', 'seed-text-reply-failed');
INSERT INTO broadcast_answers (reply_id, draft_id, sent_by, body, status, created_at, sent_at)
SELECT r.id, gen_random_uuid(), r.dealt_by,
  jsonb_build_object('type', 'doc', 'content', jsonb_build_array(jsonb_build_object('type', 'paragraph', 'content',
    jsonb_build_array(jsonb_build_object('type', 'text', 'text', CASE r.provider_message_id
      WHEN 'seed-text-reply-read' THEN 'Yes, the Friends Meeting House, by the station.'
      ELSE 'It''s the big room on the ground floor, through the main doors.' END))))),
  'sent', r.dealt_at, r.dealt_at
FROM broadcast_replies r WHERE r.provider_message_id IN ('seed-text-reply-read', 'seed-text-reply-failed');
-- Each answer by WhatsApp's send, from our number, as WhatsApp's ID for it
-- is its reply's with "answer-" before it; the email answer's is Gmail's.
INSERT INTO sends (at, purpose, provider, went_as, from_address, address, outcome, message_id, broadcast_answer_id)
SELECT a.sent_at, 'broadcast-answer', 'whatsapp', 'whatsapp', '+447700900000', r.from_address, 'sent',
  'answer-' || r.provider_message_id, a.id
FROM broadcast_answers a JOIN broadcast_replies r ON r.id = a.reply_id WHERE r.provider_message_id IS NOT NULL;
INSERT INTO send_events (send_id, at, kind, details)
SELECT x.id, x.at + e.after, e.kind, e.details
FROM sends x JOIN (VALUES
  ('answer-seed-text-reply-read', interval '1 minute', 'delivered', '{}'::jsonb),
  ('answer-seed-text-reply-read', interval '5 minutes', 'read', '{}'::jsonb),
  ('answer-seed-text-reply-failed', interval '1 minute', 'failed', '{"code": 131026, "title": "Message undeliverable"}'::jsonb)
) e (answer, after, kind, details) ON e.answer = x.message_id;
UPDATE broadcast_replies SET outcome = NULL, dealt_by = NULL, dealt_at = NULL
WHERE provider_message_id = 'seed-text-reply-failed';

-- ------------------------------------------------------ contact preferences

-- Someone who's no supporter unsubscribed from the newsletter by an old
-- email's link, which CiviCRM accepted; and lifted "No bulk emails" on the
-- contact preferences page, beside its words, which CiviCRM has still to answer.
-- A link to Jane's settings, asked for an hour ago, which the public pages
-- open (tests/routes.ts).
WITH seed_out AS (
  INSERT INTO opt_outs (address, list, source, source_ref, unsubscribed_at)
  VALUES ('gone.seed@example.com', 'newsletter', 'link', 'seed-link-gone', now() - interval '4 days') RETURNING id, unsubscribed_at
)
INSERT INTO civicrm_updates (opt_out_id, change, list, email, occurred_at, source, tries, tried_at, status, answered_at)
SELECT id, 'unsubscribe', 'newsletter', 'gone.seed@example.com', unsubscribed_at, 'pauseai.uk:link', 1,
  unsubscribed_at + interval '1 hour', 'accepted', unsubscribed_at + interval '1 hour'
FROM seed_out;
WITH seed_lift AS (
  INSERT INTO preference_choices (address, way, topic, wording, chosen_at)
  VALUES ('lifted.seed@example.com', 'email', 'bulk', 'PauseAI UK and PauseAI Global can send me bulk email again.', now() - interval '20 minutes')
  RETURNING id, chosen_at, wording
)
INSERT INTO civicrm_updates (choice_id, change, email, occurred_at, source, wording)
SELECT id, 'allow_bulk_email', 'lifted.seed@example.com', chosen_at, 'pauseai.uk:preferences', wording FROM seed_lift;
INSERT INTO preference_links (token_hash, address, created_at, expires_at)
VALUES (encode(sha256('seed-settings-jane'::bytea), 'hex'), 'jane.fixture@example.com', now() - interval '1 hour', now() + interval '7 days' - interval '1 hour');

-- --------------------------------------------------------------- errors

-- What went wrong outside a job's run (lib/server/errors-seen.ts), one of
-- each kind of thing: a Postgres error in a staff page, still happening; a
-- problem our code reported, last week; a page that fell over in someone's
-- browser; and something else a browser threw, which nobody is emailed
-- about, marked done since it was last seen. Each was last due an email
-- over a day ago, so none counts towards this hour's emails.
INSERT INTO errors_seen (id, key, kind, route, name, code, words, latest_words, latest_stack, latest_browser, first_seen, last_seen, count, alerted_at, alerted_count, done_at, done_by)
OVERRIDING SYSTEM VALUE VALUES
  (1, 'seed-render', 'render', '/staff/politicians/people/[id]', 'error', '23505 notes_pkey',
   'duplicate key value violates unique constraint <text>', 'duplicate key value violates unique constraint "notes_pkey"',
   E'error: duplicate key value violates unique constraint "notes_pkey"\n    at async query (.next/server/chunks/ssr/lib_server_db_ts_4f2a._.js:1:2345)\n    at async addNote (.next/server/chunks/ssr/lib_server_notes_ts_9c1b._.js:1:678)',
   NULL, now() - interval '8 days', now() - interval '2 hours', 12, now() - interval '26 hours', 9, NULL, NULL),
  (2, 'seed-problem', 'problem', '', '', NULL,
   'Turnstile couldn''t be reached', 'Turnstile couldn''t be reached: fetch failed (connect ETIMEDOUT 192.0.2.7:443)',
   NULL, NULL, now() - interval '6 days', now() - interval '6 days', 7, now() - interval '6 days', 1, NULL, NULL),
  (3, 'seed-browser-page', 'browser-page', '/campaigns/<id>/write', 'TypeError', NULL,
   'can''t access property <text>, draft is undefined', 'can''t access property "content", draft is undefined',
   E'LetterEditor@https://pauseai.example.org/_next/static/chunks/4f2a.js:1:2345\nrenderWithHooks@https://pauseai.example.org/_next/static/chunks/9c1b.js:1:678',
   'Firefox 131', now() - interval '3 days', now() - interval '3 days', 1, now() - interval '3 days', 1, NULL, NULL),
  (4, 'seed-browser-other', 'browser-other', '/', 'Error', NULL,
   'ResizeObserver loop completed with undelivered notifications.', 'ResizeObserver loop completed with undelivered notifications.',
   'onResize@https://pauseai.example.org/_next/static/chunks/77aa.js:1:91',
   'Safari 18', now() - interval '20 days', now() - interval '4 days', 31, NULL, 0,
   now() - interval '3 days', 'jane.smith@pauseai.uk');
SELECT setval(pg_get_serial_sequence('errors_seen', 'id'), (SELECT max(id) FROM errors_seen));

-- Every draft broadcast is to a list, as the writer makes one: Updates +
-- Luma, a yes to the newsletter or events (LIST_TOPICS), by its channel.
UPDATE mailings SET topic = 'newsletter', also_topics = '{events}',
  filter = jsonb_set(filter, '{params,contact}', to_jsonb(channel || ':newsletter:yes ' || channel || ':events:yes'))
WHERE audience = 'supporters' AND state = 'draft' AND topic = 'events' AND also_topics = '{}';

-- ------------------------------------------------------------------ press

-- What the press survey found on an earlier night (lib/press/survey.server.ts):
-- a piece the LLM couldn't place, waiting for staff, who were told of it;
-- and one it judged not ours, folded away under Removed on the Press page.
-- Their links aren't the fake Google News's (fixtures/fakes/google-news.ts),
-- so a run of the survey finds its own beside them. Their sites are tiered
-- as the survey would have had them tiered (press_sources).
INSERT INTO press_sources (site, name, tier, reason) VALUES
  ('exampledaily.co.uk', 'Example Daily', 3, 'A regional daily.'),
  ('examplebusiness.com', 'Example Business', 2, 'A national business paper.');
INSERT INTO press_finds (google_link, title, outlet_name, published, found_at, state, url, passage, verdict, org, reason, reads, notified_at, medium, site)
VALUES
  ('https://news.google.com/rss/articles/seed-unclear', 'Campaigners call for a pause on frontier AI', 'Example Daily',
   '2026-10-05', now() - interval '3 days', 'waiting', 'https://www.exampledaily.co.uk/campaigners-pause',
   'Members of PauseAI handed in a petition at the town hall.', 'unclear', 'unclear',
   'It names PauseAI, but not which group.', 1, now() - interval '3 days', 'Article', 'exampledaily.co.uk'),
  ('https://news.google.com/rss/articles/seed-phrase', 'Bank to pause AI loan decisions', 'Example Business',
   '2026-10-04', now() - interval '3 days', 'not ours', 'https://www.examplebusiness.com/bank-ai',
   'The bank will pause AI decisions on loans while regulators review them.', 'not ours', 'none',
   'Only the phrase "pause AI", about a bank.', 1, NULL, 'Article', 'examplebusiness.com');

-- ---------------------------------------------------- the WhatsApp waiting room

-- The community's link, and three people who asked to join by messaging our
-- number: Sam replied "hi", so is held, over a day ago, so WhatsApp takes nothing more from our number; an advert from an investment club was
-- dismissed; Priya hasn't replied. None was let in, so none is a supporter.
INSERT INTO waiting_room_links (link, set_by, set_at)
VALUES ('https://chat.whatsapp.com/FixtureInvite', 'jo@pauseai.uk', now() - interval '20 days');
INSERT INTO waiting_room (number, profile_name, came_from, asked_at, state, held_why, decided_by, decided_at) VALUES
  ('+447700900911', 'Sam', 'footer', now() - interval '27 hours', 'held', 'It gives no reason for joining.', NULL, NULL),
  ('+447700900912', 'Crypto Gains', 'site', now() - interval '2 days', 'dismissed', NULL, 'jo@pauseai.uk',
    now() - interval '1 day'),
  ('+447700900913', 'Priya', 'parents', now() - interval '30 minutes', 'asked', NULL, NULL, NULL);
INSERT INTO waiting_room_messages (person_id, at, ours, body, provider_message_id)
SELECT w.id, w.asked_at + m.after, m.ours, m.body, CASE WHEN NOT m.ours THEN 'fixture-waiting-' || w.id || '-' || m.n END
FROM waiting_room w
JOIN (VALUES
  ('+447700900911', 1, interval '0', false, 'Hi PauseAI UK, I''d like to join (footer)'),
  ('+447700900911', 2, interval '1 second', true, 'Thanks for asking to join PauseAI UK''s WhatsApp community! To help us keep out bots, could you reply with a line about why you''re interested in PauseAI?'),
  ('+447700900911', 3, interval '5 minutes', false, 'hi'),
  ('+447700900912', 1, interval '0', false, 'join (site)'),
  ('+447700900912', 2, interval '1 second', true, 'Thanks for asking to join PauseAI UK''s WhatsApp community! To help us keep out bots, could you reply with a line about why you''re interested in PauseAI?'),
  ('+447700900912', 3, interval '2 minutes', false, 'Investment discussion group, all investors welcome: https://chat.whatsapp.com/AbCdEf123'),
  ('+447700900913', 1, interval '0', false, 'Hi PauseAI UK, I''d like to join (parents)'),
  ('+447700900913', 2, interval '1 second', true, 'Thanks for asking to join PauseAI UK''s WhatsApp community! To help us keep out bots, could you reply with a line about why you''re interested in PauseAI?')
) m (number, n, after, ours, body) ON m.number = w.number
ORDER BY w.id, m.n;
-- Two numbers that wrote to ours without answering a text or asking to join:
-- Kim, whom Jo answered, so on Other messages; and Lee, waiting on To check.
INSERT INTO waiting_room (number, profile_name, state, dealt_by, dealt_at) VALUES
  ('+447700900914', 'Kim', 'stray', 'jo@pauseai.uk', now() - interval '1 day' + interval '1 hour'),
  ('+447700900915', 'Lee', 'stray', NULL, NULL);
INSERT INTO waiting_room_messages (person_id, at, ours, body, provider_message_id)
SELECT w.id, now() - m.ago, m.ours, m.body, CASE WHEN NOT m.ours THEN 'fixture-stray-' || w.id || '-' || m.n END
FROM waiting_room w
JOIN (VALUES
  ('+447700900914', 1, interval '1 day', false, 'Is the march still on if it rains?'),
  ('+447700900914', 2, interval '1 day' - interval '1 hour', true, 'Yes, rain or shine! See you there.'),
  ('+447700900915', 1, interval '2 hours', false, 'Who is this?')
) m (number, n, ago, ours, body) ON m.number = w.number
ORDER BY w.id, m.n;
-- Each message of ours by its send, from our number, which WhatsApp took.
INSERT INTO sends (at, purpose, provider, went_as, from_address, address, outcome, message_id, waiting_room_message_id)
SELECT m.at, 'waiting-room', 'whatsapp', 'whatsapp', '+447700900000', w.number, 'sent', 'fixture-waiting-ours-' || m.id, m.id
FROM waiting_room_messages m JOIN waiting_room w ON w.id = m.person_id WHERE m.ours;

-- Each broadcast, mailing, campaign and conference a staff member made is watched by them,
-- as making one starts someone watching it.
INSERT INTO watchers (mailing_id, email, why, since)
SELECT m.id, m.created_by, 'created', m.created_at FROM mailings m JOIN staff_accounts s ON s.email = m.created_by;
INSERT INTO watchers (campaign_slug, email, why, since)
SELECT c.slug, c.created_by, 'created', c.created_at FROM campaigns c JOIN staff_accounts s ON s.email = c.created_by;
INSERT INTO watchers (conference_id, email, why, since)
SELECT c.id, c.created_by, 'created', c.created_at FROM conferences c JOIN staff_accounts s ON s.email = c.created_by;

-- What waits for staff, as notifications, as the site leaves them: each
-- politician in office whose address is blocked, and each mailing with
-- politicians' replies waiting (replyToCheck in lib/letters/copy-states.ts),
-- each sent to the notification inbox when it opened.
INSERT INTO notifications (kind, blocked_address, opened_at)
SELECT DISTINCT ON (b.address) 'address-blocked', b.address, p.at
FROM email_blocks b
  JOIN email_problems p ON p.id = b.problem_id
  JOIN notable_people n ON lower(n.email) = b.address AND n.status = 'in_office'
ORDER BY b.address;
INSERT INTO notifications (kind, mailing_id, facts, opened_at)
SELECT 'mailing-replies', m.id, jsonb_build_object('replies', count(*)), min(r.at)
FROM letter_replies r
  JOIN letters_from_pauseai p ON p.id = r.letter_id
  JOIN mailings m ON m.id = p.mailing_id
WHERE NOT r.from_us AND NOT r.from_supporter
  AND NOT EXISTS (SELECT 1 FROM letter_events e WHERE e.letter_id = r.letter_id AND e.status = 'auto_reply'
    AND e.details->>'gmailMessageId' = r.gmail_message_id)
  AND NOT EXISTS (SELECT 1 FROM letter_replies d WHERE d.letter_id = r.letter_id AND (d.at, d.id) >= (r.at, r.id)
    AND (d.from_us OR d.dealt_at IS NOT NULL))
  AND NOT EXISTS (SELECT 1 FROM ask_statuses s JOIN letters sl ON sl.notable_person_id = s.notable_person_id
    WHERE sl.id = r.letter_id AND s.ask = m.ask AND s.updated_at >= r.at AND s.updated_by LIKE '%@%')
GROUP BY m.id;
INSERT INTO notifications (kind, mailing_id, facts, opened_at)
SELECT 'broadcast-replies', c.mailing_id, jsonb_build_object('replies', count(*)), min(r.received_at)
FROM broadcast_replies r JOIN broadcast_messages c ON c.id = r.message_id
WHERE r.outcome IS NULL AND NOT r.automatic
GROUP BY c.mailing_id;
-- Each conference with people waiting for a place at its events (lib/conferences/waiting.server.ts).
INSERT INTO notifications (kind, conference_id, facts, opened_at)
SELECT 'conference-waiting', ce.conference_id, jsonb_build_object('people', count(DISTINCT g.user_id)), min(g.registered_at)
FROM luma_guests g JOIN conference_events ce ON ce.luma_event_id = g.event_id
WHERE g.approval_status = 'pending_approval' AND g.removed_at IS NULL
GROUP BY ce.conference_id;
-- Every body's import held for a decision, and every job whose newest run
-- failed, as the dashboard showed them. None is emailed now.
INSERT INTO notifications (kind, facts, opened_at)
SELECT DISTINCT ON (job) 'import-held', jsonb_build_object('job', job), at
FROM import_runs WHERE status = 'held' ORDER BY job, at DESC;
INSERT INTO notifications (kind, facts, opened_at)
SELECT 'job-failed', jsonb_build_object('job', job), at
FROM (SELECT DISTINCT ON (job) job, status, at FROM import_runs
      WHERE result->>'stoppedBy' IS DISTINCT FROM 'running' ORDER BY job, at DESC, id DESC) newest
WHERE status = 'failed';
-- Each error still to do; templates WhatsApp is deciding on, approved with a
-- draft on it, and rejected; a broadcast that gave up; what WhatsApp said of
-- our number; and the mail in policy@ that matched nothing.
INSERT INTO notifications (kind, error_id, opened_at)
SELECT 'error-seen', id, first_seen FROM errors_seen WHERE done_at IS NULL;
INSERT INTO notifications (kind, template_id, facts, opened_at)
SELECT DISTINCT ON (t.id) CASE v.status WHEN 'pending' THEN 'template-submitted' WHEN 'rejected' THEN 'template-rejected'
    ELSE 'template-approved' END,
  t.id, CASE WHEN v.status = 'pending' THEN '{}'::jsonb ELSE jsonb_build_object('variant', v.id) END,
  coalesce(v.approved_at, v.rejected_at, v.created_at)
FROM whatsapp_templates t JOIN whatsapp_template_variants v ON v.id = t.default_variant_id
WHERE v.status IN ('pending', 'rejected')
   OR (v.status = 'approved' AND EXISTS (SELECT 1 FROM mailings m WHERE m.template_id = t.id AND m.state = 'draft'))
ORDER BY t.id;
INSERT INTO notifications (kind, mailing_id, facts, opened_at)
SELECT 'broadcast-gave-up', id, '{"people": 12}', waiting_since FROM mailings
WHERE audience = 'supporters' AND title = 'Volunteer evening';
-- The template of the text sending now, its quality lowered to medium.
INSERT INTO notifications (kind, template_id, facts, opened_at)
SELECT 'template-quality', t.id, jsonb_build_object('variant', t.default_variant_id, 'quality', 'YELLOW'),
  now() - interval '1 day'
FROM whatsapp_templates t WHERE t.name = 'Our next event is on Saturday.';
INSERT INTO notifications (kind, facts, opened_at) VALUES
  ('whatsapp-alert', '{"alert": {"field": "phone_number_quality_update",
     "value": {"display_phone_number": "447700900000", "event": "DOWNGRADE", "current_limit": "TIER_1K"}}}',
   now() - interval '5 hours'),
  ('unmatched-mail', '{"messages": 1}', now() - interval '2 days'),
  -- Sam, held, and Lee, a stray number waiting: the waiting room's To check.
  ('waiting-room', '{"people": 2}', now() - interval '3 hours');
-- Each campaign with letters whose replies wait for staff (countCampaignReplies in
-- lib/campaigns/reply-notifications.server.ts), as the mailings' above.
INSERT INTO notifications (kind, campaign_slug, facts, opened_at)
SELECT 'campaign-replies', c.slug, jsonb_build_object('replies', count(DISTINCT l.id)), min(r.at)
FROM letter_replies r
  JOIN letters l ON l.id = r.letter_id
  JOIN letters_from_supporters s ON s.id = l.id
  JOIN campaigns c ON c.slug = s.campaign
WHERE l.status NOT IN ('queued', 'scheduled', 'sending') AND NOT r.from_us AND NOT r.from_supporter
  AND NOT EXISTS (SELECT 1 FROM letter_events e WHERE e.letter_id = r.letter_id AND e.status = 'auto_reply'
    AND e.details->>'gmailMessageId' = r.gmail_message_id)
  AND NOT EXISTS (SELECT 1 FROM letter_replies d WHERE d.letter_id = r.letter_id AND (d.at, d.id) >= (r.at, r.id)
    AND (d.from_us OR d.dealt_at IS NOT NULL))
  AND NOT EXISTS (SELECT 1 FROM ask_statuses st JOIN letters sl ON sl.notable_person_id = st.notable_person_id
    WHERE sl.id = r.letter_id AND st.ask = c.ask AND st.updated_at >= r.at AND st.updated_by LIKE '%@%')
GROUP BY c.slug;
-- The stall's email, scheduled, waits for CiviCRM, which didn't answer when it was to go.
UPDATE mailings SET waiting_since = now() - interval '40 minutes', wait_reason = 'civicrm', wait_said = 'CiviCRM answered 503'
WHERE audience = 'supporters' AND title = 'Stall on Saturday';
INSERT INTO notifications (kind, mailing_id, opened_at)
SELECT 'broadcast-waiting', id, waiting_since FROM mailings WHERE audience = 'supporters' AND title = 'Stall on Saturday';
-- The flyering template, paused by WhatsApp, stopping its texts.
UPDATE whatsapp_template_variants v SET status = 'paused', stopped_at = now() - interval '6 hours'
FROM whatsapp_templates t WHERE t.default_variant_id = v.id AND t.name = 'We are flyering on Saturday.';
INSERT INTO notifications (kind, template_id, facts, opened_at)
SELECT 'template-stopped', t.id, jsonb_build_object('variant', t.default_variant_id, 'texts',
    (SELECT count(*) FROM broadcast_messages b JOIN mailings m ON m.id = b.mailing_id WHERE m.template_id = t.id)),
  now() - interval '6 hours'
FROM whatsapp_templates t WHERE t.name = 'We are flyering on Saturday.';
-- The Norwich meetup, which the import couldn't tag.
INSERT INTO notifications (kind, luma_event_id, opened_at) VALUES ('event-untagged', 'evt-seed-norwich-meetup', now() - interval '2 hours');
-- Samuel's Gmail and the policy inbox's, which Google disconnected: neither has a token.
INSERT INTO notifications (kind, gmail_account, opened_at) VALUES
  ('gmail-disconnected', 'samuel.whitlock@pauseai.uk', now() - interval '1 day'),
  ('inbox-disconnected', 'policy@pauseai.uk', now() - interval '4 hours');
-- The newest Luma import's problem, below; the press finds waiting; the letters inbox's newest read's mail it
-- couldn't account for.
INSERT INTO notifications (kind, facts, opened_at)
SELECT 'press-finds', jsonb_build_object('job', 'import-press', 'finds', count(*)), min(found_at)
FROM press_finds WHERE state = 'waiting';
INSERT INTO notifications (kind, facts, opened_at) VALUES
  ('letters-not-understood', '{"job": "read-gmail", "messages": 1}', now() - interval '30 minutes');
-- The newest Luma import reported guests' numbers it couldn't read, as the job's own problem.
UPDATE import_runs SET problems = jsonb_build_array(jsonb_build_object(
    'code', 'events.numbersUnread', 'values', jsonb_build_object('unread', 2, 'event', 'evt-fixture-london-protest'),
    'what', 'Some guests'' phone numbers were badly formatted, so they were imported without them. Fix them in Luma: 2 on event evt-fixture-london-protest'))
WHERE id = (SELECT id FROM import_runs WHERE job = 'import-luma' ORDER BY at DESC, id DESC LIMIT 1);
INSERT INTO notifications (kind, facts, opened_at) VALUES ('job-problems', '{"job": "import-luma"}', now() - interval '1 hour');
INSERT INTO notification_sends (notification_id, channel, recipient, sent_at)
SELECT id, 'email', 'fixture-notifications@pauseai.uk', opened_at FROM notifications;

-- March to Freeze AI's email to its Updates, sent a week ago by Postmark from
-- hello@marchtofreeze.ai, with Dana's copy, whose unsubscribe link the public
-- pages open at its address; and a link to Dana's contact preferences
-- there (tests/routes.ts).
WITH sent AS (
  INSERT INTO mailings (title, subject, audience, channel, provider, topic, also_topics, filter, body, created_by,
    sent_from, from_name, due_at, state, org_id)
  VALUES ('March news', 'March news', 'supporters', 'email', 'postmark', 'newsletter', ARRAY['events'],
    '{"list": "supporters", "params": {"contact": ["email:newsletter:yes", "email:events:yes"]}}',
    '{"type": "doc", "content": [{"type": "paragraph", "content": [{"type": "text", "text": "See you in San Francisco."}]}]}',
    'admin@pauseai.uk', 'hello@marchtofreeze.ai', 'March to Freeze AI', now() - interval '7 days', 'sent', 2)
  RETURNING id
)
INSERT INTO broadcast_messages (mailing_id, supporter_id, address, status, link_token_hash, topics, sent_at,
  rfc_message_id, merge_values, org_id)
SELECT sent.id, l.supporter_id, l.matched_value, 'delivered',
  encode(sha256(convert_to('seed-unsubscribe-treaty', 'UTF8')), 'hex'), ARRAY['newsletter', 'events'],
  now() - interval '7 days', 'seed-treaty-copy@marchtofreeze.ai', '{"name": "Dana Treaty", "values": {}, "meets": []}', 2
FROM sent JOIN supporter_links l ON l.matched_by = 'email' AND l.matched_value = 'dana.treaty@example.com' AND l.org_id = 2;
INSERT INTO preference_links (token_hash, address, created_at, expires_at, org_id)
VALUES (encode(sha256('seed-settings-treaty'::bytea), 'hex'), 'dana.treaty@example.com', now() - interval '1 hour',
  now() + interval '7 days' - interval '1 hour', 2);

-- The supporters list as the next import's run leaves it, worked out from all of the above, Erin gone.
REFRESH MATERIALIZED VIEW supporters_list_all;
