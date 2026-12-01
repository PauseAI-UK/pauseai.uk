-- The forms: one row for each of our forms, saying what a yes on it means,
-- which the consent rules read in place of naming forms
-- (docs/domain-concepts.md, "Form entries").
CREATE TABLE forms (
  -- As form_entries.form has it.
  form text PRIMARY KEY CHECK (form <> ''),
  -- Whether a yes covers PauseAI UK Updates by email, to the entry's email,
  -- and by text, to its number.
  yes_email boolean NOT NULL,
  yes_text boolean NOT NULL,
  -- The reason its yes has in consent_answers, which chooses the words the
  -- pages give it.
  yes_reason text NOT NULL CHECK (yes_reason IN ('asked', 'signed-up', 'wrote', 'joined-whatsapp')),
  -- Whether a number given on it is a yes to texts about events, whatever
  -- the entry said to Updates.
  number_gives_event_texts boolean NOT NULL DEFAULT false,
  -- Whether an opt-out of Updates texts in force beats its yes by text,
  -- however old the opt-out: for a form whose entries aren't dated when the
  -- person said yes.
  stop_always_wins boolean NOT NULL DEFAULT false,
  CHECK (NOT stop_always_wins OR (yes_text AND NOT yes_email))
);

-- What the consent rules said of each form by name. A march's sign-up says
-- "by email, text and phone", and April 2027's asks for a number "for text
-- updates about events"; November 2026's asked for it for the day alone. A
-- paper sign-up and the waiting room have no box: signing up is the yes.
-- The WhatsApp community's uploads aren't dated when their members joined.
INSERT INTO forms (form, yes_email, yes_text, yes_reason, number_gives_event_texts, stop_always_wins) VALUES
  ('email-your-mp', true, false, 'asked', false, false),
  ('web-form', true, false, 'asked', false, false),
  ('web-form-before-box', true, false, 'wrote', false, false),
  ('march-2026-11', true, true, 'asked', false, false),
  ('march-2027-04', true, true, 'asked', true, false),
  ('paper-signup', true, true, 'signed-up', false, false),
  ('whatsapp-community', false, true, 'joined-whatsapp', false, true),
  ('whatsapp-join', true, true, 'asked', false, false);

-- pauseai.info's letter form had no consent box before 23 September 2026,
-- and writing was the yes: those letters are a form of their own, whose
-- entries are a yes.
ALTER TABLE form_entries DROP CONSTRAINT form_entries_form_check;
UPDATE form_entries SET form = 'web-form-before-box', contact_consent = true
WHERE form = 'web-form' AND created_at < '2026-09-23' AND NOT contact_consent;
ALTER TABLE form_entries ADD CONSTRAINT form_entries_form_fkey FOREIGN KEY (form) REFERENCES forms (form);

-- An entry has an email or a number, whichever form it's for.
ALTER TABLE form_entries DROP CONSTRAINT form_entries_email_check;
ALTER TABLE form_entries ADD CONSTRAINT form_entries_email_check CHECK (email IS NOT NULL OR phone IS NOT NULL);

CREATE OR REPLACE VIEW consent_answers AS
-- An opt-out in force.
SELECT o.address, o.way, o.list AS topic, 'said' AS kind, 'no' AS send, 'unsubscribed' AS reason,
  o.unsubscribed_at AS at, o.source
FROM opt_outs o
WHERE o.list IN ('newsletter', 'events', 'volunteering') AND o.resubscribed_at IS NULL
UNION ALL
-- A no to the newsletter is a no to events by the same way: PauseAI
-- Updates including Luma is a yes to either, and a no to Updates stops both.
SELECT o.address, o.way, 'events', 'said', 'no', 'unsubscribed', o.unsubscribed_at, o.source
FROM opt_outs o
WHERE o.list = 'newsletter' AND o.way IN ('email', 'text') AND o.resubscribed_at IS NULL
UNION ALL
-- A yes on one of our forms, by each way its form's yes covers, and a no,
-- which only a box left unticked is, by each way a yes would have covered.
SELECT lower(trim(f.email)), 'email', 'newsletter', 'said', 'yes', m.yes_reason, f.created_at, f.form
FROM form_entries f JOIN forms m ON m.form = f.form
WHERE f.contact_consent AND m.yes_email AND f.email IS NOT NULL
UNION ALL
SELECT f.phone, 'text', 'newsletter', 'said', 'yes', m.yes_reason, f.created_at, f.form
FROM form_entries f JOIN forms m ON m.form = f.form
WHERE f.contact_consent AND m.yes_text AND NOT m.stop_always_wins AND f.phone IS NOT NULL
UNION ALL
SELECT lower(trim(f.email)), 'email', 'newsletter', 'nothing', 'no', 'declined', f.created_at, f.form
FROM form_entries f JOIN forms m ON m.form = f.form
WHERE NOT f.contact_consent AND m.yes_email AND f.email IS NOT NULL
UNION ALL
SELECT f.phone, 'text', 'newsletter', 'nothing', 'no', 'declined', f.created_at, f.form
FROM form_entries f JOIN forms m ON m.form = f.form
WHERE NOT f.contact_consent AND m.yes_text AND f.phone IS NOT NULL
UNION ALL
-- A yes by text on a form whose entries aren't dated when the person said
-- it: from the first of them, unless they've opted out since, or before.
SELECT f.phone, 'text', 'newsletter', 'said', 'yes', m.yes_reason, min(f.created_at), f.form
FROM form_entries f JOIN forms m ON m.form = f.form
WHERE f.contact_consent AND m.yes_text AND m.stop_always_wins AND f.phone IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM opt_outs o WHERE o.way = 'text' AND o.address = f.phone
    AND o.list = 'newsletter' AND o.resubscribed_at IS NULL)
GROUP BY f.phone, f.form, m.yes_reason
UNION ALL
-- A box ticked on the email settings page.
SELECT p.address, p.way, p.topic, 'said', 'yes', 'chose', p.chosen_at, 'preferences'
FROM preference_choices p
WHERE p.topic <> 'bulk'
UNION ALL
-- Volunteering chosen there, by email or text, is a yes to the newsletter,
-- unless they've opted out of it.
SELECT p.address, p.way, 'newsletter', 'said', 'yes', 'volunteered', min(p.chosen_at), 'preferences'
FROM preference_choices p
WHERE p.topic = 'volunteering' AND p.way IN ('email', 'text')
  AND NOT EXISTS (SELECT 1 FROM opt_outs o WHERE o.way = p.way AND o.address = p.address
    AND o.list = 'newsletter' AND o.resubscribed_at IS NULL)
GROUP BY p.address, p.way
UNION ALL
-- A member of the UK chapter, while a pull returns them, unless they've
-- unsubscribed from CiviCRM's newsletter list.
SELECT c.email, 'email', 'newsletter', 'said', 'yes', 'member', min(civicrm_joined_at(c.joined_date, c.first_seen_at)),
  'civicrm'
FROM civicrm_contacts c
WHERE c.gone_at IS NULL AND c.newsletter <> 'unsubscribed' AND c.email IS NOT NULL
GROUP BY c.email
UNION ALL
-- On CiviCRM's volunteer list, while a pull returns the contact.
SELECT c.email, 'email', 'volunteering', 'said', 'yes', 'subscribed', min(c.volunteer_updates_since), 'civicrm'
FROM civicrm_contacts c
WHERE c.gone_at IS NULL AND c.volunteer_updates = 'subscribed' AND c.email IS NOT NULL
GROUP BY c.email
UNION ALL
-- A member's number: a volunteer's (one who chose to volunteer or lead, or
-- joined before the join form asked) is a yes to volunteering calls and
-- texts and newsletter texts; anyone else's a reason there's none for
-- volunteering.
SELECT c.phone, t.way, t.topic, CASE WHEN v.volunteer THEN 'said' ELSE 'nothing' END,
  CASE WHEN v.volunteer THEN 'yes' ELSE 'no' END, CASE WHEN v.volunteer THEN 'volunteered' ELSE 'not-volunteer' END,
  civicrm_joined_at(c.joined_date, c.first_seen_at), 'civicrm'
FROM civicrm_contacts c
  CROSS JOIN LATERAL (SELECT coalesce(c.intent IN ('volunteer', 'lead')
    OR (c.intent IS NULL AND c.joined_date < '2026-06-30'), false) AS volunteer) v
  JOIN (VALUES ('volunteering', 'call'), ('volunteering', 'text'), ('newsletter', 'text')) t (topic, way)
    ON v.volunteer OR t.topic = 'volunteering'
WHERE c.gone_at IS NULL AND c.phone IS NOT NULL
UNION ALL
-- Gone from the chapter: a member, for the newsletter; one on the volunteer
-- list, for volunteering; one who gave a number, for what it was for.
SELECT c.email, 'email', t.topic, 'nothing', 'no', 'left', c.gone_at, 'civicrm'
FROM civicrm_contacts c
  JOIN (VALUES ('newsletter'), ('volunteering')) t (topic) ON t.topic = 'newsletter' OR c.volunteer_updates <> 'not_on_list'
WHERE c.gone_at IS NOT NULL AND c.email IS NOT NULL
UNION ALL
SELECT c.phone, t.way, t.topic, 'nothing', 'no', 'left', c.gone_at, 'civicrm'
FROM civicrm_contacts c, (VALUES ('volunteering', 'call'), ('volunteering', 'text'), ('newsletter', 'text')) t (topic, way)
WHERE c.gone_at IS NOT NULL AND c.phone IS NOT NULL
UNION ALL
-- On the Luma calendar, or not.
SELECT l.email, 'email', 'events', 'said', 'yes', 'following', min(l.contact_since), 'luma'
FROM luma_people l
WHERE l.contact_since IS NOT NULL
GROUP BY l.email
UNION ALL
SELECT DISTINCT l.email, 'email', 'events', 'nothing', 'no', 'not-following', NULL::timestamptz, 'luma'
FROM luma_people l
UNION ALL
-- A number given at a Luma registration has the answer of the account that
-- gave it, of those on the calendar: of several, a yes if any is, from the
-- newest; else the newest unsubscribe.
SELECT g.phone, 'text', 'events', 'said', CASE WHEN bool_or(o.id IS NULL) THEN 'yes' ELSE 'no' END,
  CASE WHEN bool_or(o.id IS NULL) THEN 'following' ELSE 'unsubscribed' END,
  CASE WHEN bool_or(o.id IS NULL) THEN max(l.contact_since) FILTER (WHERE o.id IS NULL) ELSE max(o.unsubscribed_at) END,
  'luma'
FROM luma_guests g
  JOIN luma_people l ON l.user_id = g.user_id AND l.contact_since IS NOT NULL
  LEFT JOIN opt_outs o ON o.way = 'email' AND o.list = 'events' AND o.address = l.email AND o.resubscribed_at IS NULL
WHERE g.phone IS NOT NULL
GROUP BY g.phone
UNION ALL
SELECT DISTINCT g.phone, 'text', 'events', 'nothing', 'no', 'not-following', NULL::timestamptz, 'luma'
FROM luma_guests g
WHERE g.phone IS NOT NULL
UNION ALL
-- A number given on a form that asks for it for texts about events.
SELECT f.phone, 'text', 'events', 'said', 'yes', 'gave-number', f.created_at, f.form
FROM form_entries f JOIN forms m ON m.form = f.form
WHERE m.number_gives_event_texts AND f.phone IS NOT NULL;

-- The supporters list keeps each supporter's sources, a form's name among them.
REFRESH MATERIALIZED VIEW supporters_list;
