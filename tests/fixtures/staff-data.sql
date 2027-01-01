-- Fake data for a development database, so every staff page has something
-- on it without importing anything: scripts/db-reset.mjs loads this with
-- DATA_FIXTURES=1 (addFixtureData in scripts/fresh-database.mjs). Every
-- table has rows, and every situation the app knows has an example. Dates
-- are relative to now(), so the dashboard's last week and the week before
-- each hold something whenever it's loaded, and each number differs
-- between the two.
--
-- The Luma people, events and first guests with "fixture" in their IDs are
-- the Luma fixtures' (lib/server/fixtures/luma-*.json and
-- outside-services.ts), and the politicians and members with Airtable IDs
-- Airtable's (airtable-*.json), by the same IDs, so an import writes the
-- same rows again rather than doubling them. The rest are made up, with
-- "seed" in their IDs. The letters go to the test MPs (lib/politicians/test-mps.json),
-- which must be in the database already, and most recent ones then to
-- Airtable's two. This file holds everyone's records; the site's own
-- linking (scripts/link-supporters.mjs) then makes the supporters from
-- them, and staff-data-linked.sql adds what's found by a supporter.

-- ---------------------------------------------------------------- staff

-- Besides the migration's admin: Jo, who opens Supporters too, logged in on
-- two devices, one session kept; Samuel, who last logged in two days ago
-- and whose link since then expired unused; each named by their Google
-- account; and an account alone, who has never logged in, so has no name.
-- The audit log has another, removed last month.
INSERT INTO staff_accounts (email, name, added_by, added_at) VALUES
  ('jo@pauseai.uk', 'Jo Bloggs', 'admin@pauseai.uk', now() - interval '100 days'),
  ('samuel.whitlock@pauseai.uk', 'Samuel Whitlock', 'admin@pauseai.uk', now() - interval '100 days'),
  ('policy@pauseai.uk', NULL, 'admin@pauseai.uk', now() - interval '6 days');
INSERT INTO staff_permissions (email, permissions, last_login_at, last_seen_at) VALUES
  ('jo@pauseai.uk', '{admin/scheduled-jobs,outreach,politicians,supporters}', now() - interval '3 hours', now() - interval '20 minutes'),
  ('samuel.whitlock@pauseai.uk', '{admin/scheduled-jobs,outreach,politicians}', now() - interval '2 days', now() - interval '2 days'),
  ('policy@pauseai.uk', '{admin/scheduled-jobs,outreach,politicians}', NULL, NULL);
INSERT INTO staff_sessions (token_hash, email, created_at, expires_at, remember, user_agent) VALUES
  ('seed-session-jo-kept', 'jo@pauseai.uk', now() - interval '3 days', now() + interval '27 days', true,
   'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15'),
  ('seed-session-jo-phone', 'jo@pauseai.uk', now() - interval '3 hours', now() + interval '21 hours', false,
   'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36'),
  ('seed-session-jo-old', 'jo@pauseai.uk', now() - interval '20 days', now() - interval '19 days', false, NULL);

-- Who's on All for what, besides the admin, whom the migrations put on All
-- for everything: Jo for broadcasts and the waiting room, Samuel for
-- mailings and press. Jo has asked not to be emailed about the waiting room.
INSERT INTO deals_with (email, part) VALUES
  ('jo@pauseai.uk', 'supporters/broadcasts'),
  ('jo@pauseai.uk', 'supporters/waiting-room'),
  ('samuel.whitlock@pauseai.uk', 'politicians/mailings'),
  ('samuel.whitlock@pauseai.uk', 'outreach/press');
INSERT INTO not_emailed (email, part) VALUES
  ('jo@pauseai.uk', 'supporters/waiting-room');

-- ---------------------------------------------------------- politicians

-- Politicians as they came from Airtable, with its record IDs: three MPs,
-- one an important target with notes; an MSP, a personal connection; one who
-- retired and one who left office. Then a peer the signatory import added; a
-- peer who died; and another MP, whose address complains. Then made-up
-- ones for every other body, varying in party, status, markers and whether
-- we have an address, with accents to search for.
CREATE TEMP TABLE seed_politicians (airtable_id text, house text, name text, salutation text, constituency text, party text, country text, email text, status text, notes text, important boolean, connection boolean, created interval, updated interval);
INSERT INTO seed_politicians VALUES
  ('recDummy', 'commons', 'Ms Dora Dummy', 'Ms Dummy', 'Hackney North and Stoke Newington', 'Labour', 'england', 'mp90001.office@parliament.uk', 'in_office', '', false, false, '60 days', '60 days'),
  ('recPlaceholder', 'commons', 'Polly Placeholder', 'Ms Placeholder', 'Cities of London and Westminster', 'Labour (Co-op)', 'england', 'polly.placeholder.mp@parliament.uk', 'in_office', E'Met at the example fair.\nRecommended', true, false, '60 days', '9 days'),
  ('recMorag', 'scottish-parliament', 'Morag Example', 'Ms Example', 'Exampleshire North', 'Example Party', 'scotland', 'morag.example.msp@parliament.example', 'in_office', '', false, true, '40 days', '40 days'),
  ('recRetired', 'commons', 'Rita Retired', 'Ms Retired', 'Old Seat', 'Independent', 'wales', NULL, 'retired', '', false, false, '40 days', '40 days'),
  ('recMo', 'commons', 'Mo Example', 'Mx Example', 'Manchester Central', 'Labour', 'england', 'mp90003.office@parliament.uk', 'in_office', '', false, false, '60 days', '60 days'),
  ('recGone', 'commons', 'Gordon Gone', 'Mr Gone', 'Former Seat', 'Independent', 'england', 'gordon.gone.mp@parliament.uk', 'left_office', '', false, false, '60 days', '20 days'),
  (NULL, 'lords', 'Lord Seedling of Example', 'Lord Seedling', NULL, 'Crossbench', NULL, NULL, 'in_office', '', false, false, '30 days', '12 days'),
  ('recDeparted', 'lords', 'Lord Departed of Example', 'Lord Departed', NULL, 'Crossbench', NULL, NULL, 'died', '', false, false, '40 days', '25 days'),
  ('recRemoved', 'commons', 'Rob Removed', 'Mr Removed', 'Removed Seat', 'Example Party', 'england', 'rob.removed.mp@parliament.uk', 'in_office', '', false, false, '40 days', '6 days'),
  ('recSeedBaroness', 'lords', 'Baroness Sample of Testwick', 'Baroness Sample', NULL, 'Conservative', NULL, 'sampleb@parliament.example', 'in_office', 'Spoke in the AI debate.', true, false, '30 days', '30 days'),
  ('recSeedAngus', 'scottish-parliament', 'Angus Placeholder', 'Mr Placeholder', 'Glen Example', 'Scottish National Party', 'scotland', 'angus.placeholder.msp@parliament.example', 'retired', '', false, false, '50 days', '50 days'),
  ('recSeedSian', 'senedd', 'Siân Enghraifft', 'Ms Enghraifft', 'Ceredigion Example', 'Plaid Cymru', 'wales', 'sian.enghraifft.ms@senedd.example', 'in_office', 'Writes back in Welsh.', false, true, '45 days', '10 days'),
  ('recSeedDafydd', 'senedd', 'Dafydd Dummy', 'Mr Dummy', 'Cardiff Example', 'Welsh Labour', 'wales', 'dafydd.dummy.ms@senedd.example', 'in_office', '', true, false, '45 days', '45 days'),
  ('recSeedRhys', 'senedd', 'Rhys Ymadawedig', 'Mr Ymadawedig', 'Old Valley', 'Welsh Conservatives', 'wales', NULL, 'left_office', '', false, false, '70 days', '70 days'),
  ('recSeedAoife', 'ni-assembly', 'Aoife Ó Sampla', 'Ms Ó Sampla', 'Belfast Example', 'Sinn Féin', 'northern-ireland', 'aoife.osampla.mla@niassembly.example', 'in_office', '', false, false, '35 days', '35 days'),
  ('recSeedWilliam', 'ni-assembly', 'William Example', 'Mr Example', 'Lagan Example', 'DUP', 'northern-ireland', NULL, 'in_office', '', true, true, '35 days', '35 days'),
  ('recSeedMayor', 'other', 'Mayor Mo Mockup', 'Mayor Mockup', 'Greater Example', 'Labour', 'england', 'mayor@greaterexample.example', 'in_office', 'Metro mayor.', false, false, '25 days', '25 days'),
  ('recSeedCllr', 'other', 'Cllr Fiona Fixture', 'Cllr Fixture', 'Example Ward', 'Green', 'england', 'fiona.fixture@council.example', 'in_office', '', false, false, '25 days', '3 days');
WITH people AS (
  INSERT INTO notable_people (kind, airtable_id, name, salutation, email, status, important_target, personal_connection, created_at, updated_at)
  SELECT 'politician', airtable_id, name, salutation, email, status, important, connection, now() - created, now() - updated
  FROM seed_politicians RETURNING id, name
)
INSERT INTO politicians (id, house, constituency, party, country)
SELECT p.id, s.house, s.constituency, s.party, s.country FROM people p JOIN seed_politicians s USING (name);
-- Their notes from Airtable, as a note each in their history, written by Airtable.
INSERT INTO notes (notable_person_id, body, written_by, created_at)
SELECT n.id, s.notes, 'Airtable', now() - s.updated FROM notable_people n JOIN seed_politicians s USING (name) WHERE s.notes <> '';
-- One whose gender the import couldn't find, so her salutation is her name, to check.
UPDATE notable_people SET salutation = name, salutation_to_check = true WHERE name = 'Siân Enghraifft';
DROP TABLE seed_politicians;

-- Made-up politicians, enough for 250 with the test MPs, so the list has
-- three pages: mostly MPs, then peers and members of the other bodies, each
-- with a party of their body; a few retired or gone, a few marked, a few
-- with no address. The made-up record ID only joins each to its row here.
CREATE TEMP TABLE made_politicians AS
SELECT i, 'recMade' || i AS airtable_id,
  (ARRAY['Alex','Bea','Cal','Dee','Eli','Fay','Gus','Hal','Ivy','Jon','Kit','Lou','Mo','Ned','Ola','Pip','Quin','Ros','Sid','Tess','Uma','Viv','Wes','Zoe'])[1 + i % 24] AS first,
  (ARRAY['Abbott','Barker','Carter','Dalton','Ellis','Fenwick','Garner','Hollis','Ingram','Jarvis','Keller','Lister','Marsh','Norris','Oakley','Parry','Quayle','Rowe','Slater','Thorne','Upton','Vance','Webb','Yates'])[1 + (i / 24 + 5 * i) % 24] AS last,
  (ARRAY['Ashford','Bramley','Colton','Dunmore','Eastwick','Farley','Glenholm','Harwood','Inverby','Kelso','Langley','Morden','Northam','Oxley','Penrith','Rydal','Stanmore','Tarleton','Westby','Yarrow'])[1 + (i * 3) % 20] AS town,
  -- A peer's territorial title, a place of its own: the town above repeats
  -- every 20, which would give peers the same names.
  CASE WHEN i % 10 IN (6, 7) THEN (ARRAY['Ashford','Bramley','Colton','Dunmore','Eastwick','Farley','Glenholm','Harwood','Inverby','Kelso','Langley','Morden','Northam','Oxley','Penrith','Rydal','Stanmore','Tarleton','Westby','Yarrow'])[1 + (i / 10 * 2 + i % 10 - 6 + i / 20) % 20] END AS seat,
  CASE WHEN i % 10 < 6 THEN 'commons' WHEN i % 10 < 8 THEN 'lords' WHEN i % 10 = 8 THEN 'scottish-parliament' WHEN i % 20 = 9 THEN 'senedd' ELSE 'ni-assembly' END AS house
FROM generate_series(1, 227) i;
WITH people AS (
  INSERT INTO notable_people (kind, airtable_id, name, salutation, email, status, important_target, personal_connection, created_at, updated_at)
  SELECT 'politician', airtable_id,
    CASE WHEN house = 'lords' THEN (CASE WHEN i % 4 = 0 THEN 'Baroness ' ELSE 'Lord ' END) || last || ' of ' || seat ELSE first || ' ' || last END,
    CASE WHEN house = 'lords' THEN (CASE WHEN i % 4 = 0 THEN 'Baroness ' ELSE 'Lord ' END) || last ELSE (CASE WHEN i % 2 = 0 THEN 'Ms ' ELSE 'Mr ' END) || last END,
    CASE WHEN i % 9 = 0 THEN NULL ELSE lower(first || '.' || last || '.' || i) || '@parliament.example' END,
    CASE WHEN i % 15 = 0 THEN 'retired' WHEN i % 23 = 0 THEN 'left_office' ELSE 'in_office' END,
    i % 17 = 0, i % 19 = 0, now() - make_interval(days => 10 + i % 50), now() - make_interval(days => i % 10)
  FROM made_politicians RETURNING id, airtable_id
)
INSERT INTO politicians (id, house, constituency, party, country)
SELECT p.id, m.house,
  CASE WHEN m.house = 'lords' THEN NULL ELSE m.town || ' ' || (ARRAY['North','South','East','West','Central','and District'])[1 + m.i % 6] END,
  CASE m.house
    WHEN 'commons' THEN (ARRAY['Labour','Conservative','Liberal Democrat','Reform UK','Green','Scottish National Party','Independent'])[1 + m.i % 7]
    WHEN 'lords' THEN (ARRAY['Crossbench','Conservative','Labour','Liberal Democrat'])[1 + m.i % 4]
    WHEN 'scottish-parliament' THEN (ARRAY['Scottish National Party','Scottish Labour','Scottish Conservatives'])[1 + m.i % 3]
    WHEN 'senedd' THEN (ARRAY['Plaid Cymru','Welsh Labour','Welsh Conservatives'])[1 + m.i % 3]
    ELSE (ARRAY['DUP','Sinn Féin','Alliance','SDLP'])[1 + m.i % 4]
  END,
  CASE m.house
    WHEN 'commons' THEN (ARRAY['england','england','england','scotland','wales','northern-ireland'])[1 + m.i % 6]
    WHEN 'lords' THEN NULL
    WHEN 'scottish-parliament' THEN 'scotland'
    WHEN 'senedd' THEN 'wales'
    ELSE 'northern-ireland'
  END
FROM people p JOIN made_politicians m USING (airtable_id);
UPDATE notable_people SET airtable_id = NULL WHERE airtable_id IN (SELECT airtable_id FROM made_politicians);
DROP TABLE made_politicians;
-- Photos, as an import keeps them, for all but every third, which shows a page without one, and those no import
-- reads, such as a mayor. A fixture build shows
-- a stand-in for each (STAND_IN_PHOTO in lib/politicians/photo-hosts.ts), as these are at made-up IDs.
UPDATE politicians SET photo_url = 'https://members-api.parliament.uk/api/Members/' || id || '/Thumbnail'
WHERE NOT is_test AND house <> 'other' AND id % 3 <> 0;

-- Two asks staff added: one no one has answered, so it can be changed or
-- deleted; and one Polly and Dora have, so its kind is fixed and it can't
-- be deleted.
INSERT INTO asks (slug, title, kind, date, url) VALUES
  ('winter-reception-dec-2026', 'Winter reception', 'event', '2026-12-09', NULL),
  ('ai-safety-briefing-jan-2027', 'AI safety briefing in Westminster, January 2027', 'event', '2027-01-20',
    'https://luma.com/ai-safety-briefing');
INSERT INTO ask_statuses (notable_person_id, ask, ask_kind, status, status_date, note, updated_by, updated_at)
SELECT id, 'ai-safety-briefing-jan-2027', 'event', CASE airtable_id WHEN 'recPlaceholder' THEN 'going' ELSE 'declined' END,
  (now() - interval '5 days')::date, '', 'jo@pauseai.uk', now() - interval '5 days'
FROM notable_people WHERE airtable_id IN ('recPlaceholder', 'recDummy');

-- A letter with more answers than a column shows, and more than a page holds:
-- 150 made-up politicians signed it and 12 declined.
INSERT INTO asks (slug, title, kind, date, url) VALUES
  ('pause-treaty-letter', 'Letter calling for a pause treaty', 'letter', '2026-03-10', NULL);
INSERT INTO ask_statuses (notable_person_id, ask, ask_kind, status, status_date, note, updated_by, updated_at)
SELECT id, 'pause-treaty-letter', 'letter', CASE WHEN rank <= 150 THEN 'signed' ELSE 'declined' END,
  '2026-03-20', '', 'jo@pauseai.uk', '2026-03-20'
FROM (SELECT id, row_number() OVER (ORDER BY name) AS rank FROM notable_people WHERE email LIKE '%@parliament.example') made
WHERE rank <= 162;

-- Statuses: Polly signed the letter to the PM last month; Dora this week;
-- the peer backs the bill, from ControlAI's letter, the week before; Backy
-- McTestface MP's bill status (lib/politicians/test-mps.json) was already there. Then
-- answers from Airtable, as production has them: each letter and the statement, and every answer an event
-- allows, across the conference and Go to Parliament, all copied with each
-- ask, 20 days ago, so dated the ask's day, or that day if the ask's is still
-- to come.
INSERT INTO ask_statuses (notable_person_id, ask, ask_kind, status, status_date, note, updated_by, updated_at)
SELECT id, 'frontier-ai-letter', 'letter', 'signed', (now() - interval '35 days')::date, 'Told us at the march', 'jo@pauseai.uk', now() - interval '34 days' FROM notable_people WHERE airtable_id = 'recPlaceholder';
INSERT INTO ask_statuses (notable_person_id, ask, ask_kind, status, status_date, note, updated_by, updated_at)
SELECT id, 'frontier-ai-letter', 'letter', 'signed', (now() - interval '2 days')::date, '', 'samuel.whitlock@pauseai.uk', now() - interval '2 days' FROM notable_people WHERE airtable_id = 'recDummy';
INSERT INTO ask_statuses (notable_person_id, ask, ask_kind, status, status_date, note, updated_by, updated_at)
SELECT id, 'controlai-letter', 'letter', 'signed', '2026-09-11', '', 'controlai', now() - interval '10 days' FROM notable_people WHERE name = 'Lord Seedling of Example';
INSERT INTO ask_statuses (notable_person_id, ask, ask_kind, status, status_date, note, updated_by, updated_at)
SELECT id, 'controlai-letter', 'letter', 'signed', (now() - interval '3 days')::date, '', 'jo@pauseai.uk', now() - interval '3 days' FROM politicians WHERE test_postcode = 'ZZ99ZZ';
INSERT INTO ask_statuses (notable_person_id, ask, ask_kind, status, status_date, note, updated_by, updated_at)
SELECT id, 'frontier-ai-letter', 'letter', 'signed', (now() - interval '1 day')::date, 'Confirmed by their office', 'jo@pauseai.uk', now() - interval '1 day' FROM politicians WHERE test_postcode = 'ZZ99ZH';
INSERT INTO ask_statuses (notable_person_id, ask, ask_kind, status, note, status_date, updated_by, updated_at)
SELECT n.id, a.ask, a.kind, a.status, a.note, least(k.date, (now() - interval '20 days')::date), 'airtable', now() - interval '20 days'
FROM (VALUES
  ('recPlaceholder', 'controlai-statement', 'letter', 'signed', ''),
  ('recPlaceholder', 'edinburgh-conference-2026', 'event', 'declined', ''),
  ('recPlaceholder', 'go-to-parliament-oct-2026', 'event', 'other', 'Meeting a member of their staff instead'),
  ('recDummy', 'go-to-parliament-oct-2026', 'event', 'going', ''),
  ('recDummy', 'edinburgh-conference-2026', 'event', 'other', 'Tentatively said yes'),
  ('recGone', 'go-to-parliament-oct-2026', 'event', 'other', 'Declined, but offered a surgery appointment instead'),
  ('recRemoved', 'go-to-parliament-oct-2026', 'event', 'other', 'Tentatively agreed to a meeting with a member of their staff'),
  ('recMorag', 'edinburgh-conference-2026', 'event', 'going', ''),
  ('recDeparted', 'edinburgh-conference-2026', 'event', 'other', 'Passed the request on'),
  ('recDeparted', 'deepmind-letter', 'letter', 'signed', ''),
  ('recRetired', 'frontier-ai-letter', 'letter', 'signed', ''),
  ('recMorag', 'deepmind-letter', 'letter', 'other', 'Wants to meet first')
) AS a (airtable_id, ask, kind, status, note) JOIN notable_people n USING (airtable_id) JOIN asks k ON k.slug = a.ask;

-- ----------------------------------------------------------------- luma

-- The fixture calendar's events, past and future, public or not, and four
-- more: a talk and a training that are over, a picnic taken off Luma,
-- cancelled, and a partner's event we may only view. Each starts at a time
-- of day such an event would in London, on the day it's due.
INSERT INTO luma_events (id, name, url, start_at, access, location, latitude, longitude, first_seen_at, changed_at, guests_synced_at, guests_failure) VALUES
  ('evt-fixture-past-glasgow-stall', 'Glasgow street stall', 'fixture-past-glasgow-stall', (date_trunc('day', now() AT TIME ZONE 'Europe/London') - interval '270 days' + interval '11 hours') AT TIME ZONE 'Europe/London', 'manage', '{"city": "Glasgow", "region": "Scotland", "country": "United Kingdom"}', 55.8617, -4.2583, now() - interval '30 days', now() - interval '30 days', now() - interval '1 hour', NULL),
  ('evt-fixture-past-london-march', 'PauseAI London March', 'fixture-past-london-march', (date_trunc('day', now() AT TIME ZONE 'Europe/London') - interval '250 days' + interval '12 hours') AT TIME ZONE 'Europe/London', 'manage', '{"city": "London", "address": "Whitehall, London", "region": "England", "country": "United Kingdom"}', 51.5045, -0.1262, now() - interval '30 days', now() - interval '30 days', now() - interval '1 hour', NULL),
  ('evt-seed-manchester-talk', 'AI and jobs: a talk in Manchester', 'seed-manchester-talk', (date_trunc('day', now() AT TIME ZONE 'Europe/London') - interval '10 days' + interval '19 hours') AT TIME ZONE 'Europe/London', 'manage', '{"city": "Manchester"}', 53.4794, -2.2453, now() - interval '30 days', now() - interval '10 days 18 hours', now() - interval '1 hour', NULL),
  ('evt-seed-online-training', 'Lobbying your MP (online training)', 'seed-online-training', (date_trunc('day', now() AT TIME ZONE 'Europe/London') - interval '4 days' + interval '19 hours') AT TIME ZONE 'Europe/London', 'manage', NULL, NULL, NULL, now() - interval '30 days', now() - interval '4 days', now() - interval '1 hour', NULL),
  ('evt-fixture-london-protest', 'PauseAI London: Protest at Parliament', 'fixture-london-protest', (date_trunc('day', now() AT TIME ZONE 'Europe/London') + interval '20 days' + interval '13 hours') AT TIME ZONE 'Europe/London', 'manage', '{"city": "London", "address": "Parliament Square, London", "region": "England", "country": "United Kingdom"}', 51.5007, -0.1268, now() - interval '30 days', now() - interval '1 day', now() - interval '1 hour', NULL),
  ('evt-fixture-online-intro', 'Introduction to PauseAI UK (online)', 'fixture-online-intro', (date_trunc('day', now() AT TIME ZONE 'Europe/London') + interval '22 days' + interval '19 hours') AT TIME ZONE 'Europe/London', 'manage', NULL, NULL, NULL, now() - interval '30 days', now() - interval '5 days', now() - interval '1 hour', NULL),
  ('evt-fixture-manchester-social', 'PauseAI Manchester Social', 'fixture-manchester-social', (date_trunc('day', now() AT TIME ZONE 'Europe/London') + interval '25 days' + interval '19 hours') AT TIME ZONE 'Europe/London', 'manage', '{"city": "Manchester", "address": "Oxford Road, Manchester", "region": "England", "country": "United Kingdom"}', 53.4794, -2.2453, now() - interval '30 days', now() - interval '5 days', now() - interval '1 hour', NULL),
  ('evt-fixture-scotland-meeting', 'PauseAI Scotland Meeting', 'fixture-scotland-meeting', (date_trunc('day', now() AT TIME ZONE 'Europe/London') + interval '28 days' + interval '18 hours 30 minutes') AT TIME ZONE 'Europe/London', 'manage', '{"address": "Venue TBD", "region": "Scotland", "country": "United Kingdom"}', NULL, NULL, now() - interval '30 days', now() - interval '5 days', NULL, NULL),
  ('evt-fixture-oxford-talk', 'AI risk talk', 'fixture-oxford-talk', (date_trunc('day', now() AT TIME ZONE 'Europe/London') + interval '30 days' + interval '19 hours') AT TIME ZONE 'Europe/London', 'manage', '{"city": "Oxford", "address": "Broad Street, Oxford", "region": "England", "country": "United Kingdom"}', 51.7548, -1.2544, now() - interval '30 days', now() - interval '5 days', NULL, NULL),
  ('evt-fixture-bristol-leafleting', 'Leafleting in Bristol', 'fixture-bristol-leafleting', (date_trunc('day', now() AT TIME ZONE 'Europe/London') + interval '32 days' + interval '11 hours') AT TIME ZONE 'Europe/London', 'manage', '{"city": "Bristol", "address": "Broadmead, Bristol", "region": "England", "country": "United Kingdom"}', 51.4545, -2.5879, now() - interval '30 days', now() - interval '5 days', NULL, NULL),
  ('evt-fixture-leicester-meetup', 'PauseAI Leicester meetup', 'fixture-leicester-meetup', (date_trunc('day', now() AT TIME ZONE 'Europe/London') + interval '36 days' + interval '18 hours 30 minutes') AT TIME ZONE 'Europe/London', 'manage', '{"city": "Leicester", "region": "England", "country": "United Kingdom"}', 52.6369, -1.1398, now() - interval '30 days', now() - interval '5 days', NULL, NULL),
  ('evt-seed-cancelled-picnic', 'PauseAI Cambridge picnic', 'seed-cancelled-picnic', (date_trunc('day', now() AT TIME ZONE 'Europe/London') + interval '10 days' + interval '12 hours') AT TIME ZONE 'Europe/London', 'manage', '{"city": "Cambridge"}', 52.2053, 0.1218, now() - interval '30 days', now() - interval '3 days', now() - interval '3 days', NULL),
  ('evt-seed-view-only', 'A partner''s event we can only view', 'seed-view-only', (date_trunc('day', now() AT TIME ZONE 'Europe/London') + interval '15 days' + interval '18 hours') AT TIME ZONE 'Europe/London', 'view', '{"city": "Leeds"}', 53.8008, -1.5491, now() - interval '30 days', now() - interval '5 days', now() - interval '1 hour', '{"said": "Luma answered 403: guests are not shared with viewers", "service": "luma", "kind": "unauthorised", "status": 403}'),
  ('evt-fixture-private-planning', 'Organisers'' planning call', 'fixture-private-planning', (date_trunc('day', now() AT TIME ZONE 'Europe/London') + interval '38 days' + interval '19 hours 30 minutes') AT TIME ZONE 'Europe/London', 'manage', NULL, NULL, NULL, now() - interval '30 days', now() - interval '5 days', NULL, NULL),
  ('evt-fixture-past-members-meeting', 'Members'' meeting', 'fixture-past-members-meeting', (date_trunc('day', now() AT TIME ZONE 'Europe/London') - interval '60 days' + interval '19 hours') AT TIME ZONE 'Europe/London', 'manage', NULL, NULL, NULL, now() - interval '90 days', now() - interval '60 days', now() - interval '1 hour', NULL);
-- Not open to everyone on Luma: the planning call is private, the meeting
-- for members only. The planning call's guests need approving, as the
-- Oxford talk's do.
UPDATE luma_events SET visibility = 'private', require_approval = true WHERE id = 'evt-fixture-private-planning';
UPDATE luma_events SET visibility = 'members-only' WHERE id = 'evt-fixture-past-members-meeting';
UPDATE luma_events SET require_approval = true WHERE id = 'evt-fixture-oxford-talk';
-- Where the Leicester meetup is shows only to those registered, as at a
-- host's home: until the import reads Luma's fixture again, which doesn't
-- say so.
UPDATE luma_events SET location_visibility = 'guests-only' WHERE id = 'evt-fixture-leicester-meetup';

-- The fixture's people and more. Those with contact_since follow the
-- calendar's emails, and its texts if they gave a number; Pat, Tom and
-- Yuki followed until they unsubscribed (opt_outs, below). Erin was
-- erased (luma_erased), so the import skips her; her row goes with her
-- supporter, once supporters are made.
INSERT INTO luma_people (user_id, email, name, contact_since, changed_at) VALUES
  ('usr-fixture-1', 'jane.fixture@example.com', 'Jane Fixture', now() - interval '31 days', now() - interval '1 day'),
  ('usr-fixture-2', 'sam.fixture@example.com', 'Sam Fixture', NULL, now() - interval '1 day'),
  ('usr-fixture-3', 'alex.fixture@example.com', 'Alex Fixture', now() - interval '20 days', now() - interval '1 day'),
  ('usr-fixture-4', 'declined.fixture@example.com', 'Dee Clined', NULL, now() - interval '1 day'),
  -- Following since she registered for the protest.
  ('usr-fixture-5', 'pat.fixture@example.com', 'Pat Fixture', now() - interval '5 days', now() - interval '1 day'),
  ('usr-fixture-6', 'follower.fixture@example.com', 'Fay Follower', now() - interval '80 days', now() - interval '1 day'),
  -- A host of the London protest, and nothing else: Luma has no name for them.
  ('usr-fixture-7', 'host.fixture@example.com', '', NULL, now() - interval '1 day'),
  ('usr-seed-7', 'omar.seed@example.com', 'Omar Seed', now() - interval '3 days', now() - interval '1 day'),
  ('usr-seed-8', 'priya.seed@example.com', 'Priya Seed', now() - interval '2 days', now() - interval '1 day'),
  ('usr-seed-9', 'tom.seed@example.com', 'Tom Seed', now() - interval '100 days', now() - interval '1 day'),
  ('usr-seed-10', 'li.seed@example.com', 'Li Seed', now() - interval '9 days', now() - interval '1 day'),
  ('usr-seed-11', 'grace.seed@example.com', 'Grace Seed', NULL, now() - interval '1 day'),
  ('usr-seed-12', 'ahmed.seed@example.com', 'Ahmed Seed', now() - interval '11 days', now() - interval '1 day'),
  ('usr-seed-13', 'rosa.seed@example.com', 'Rosa Seed', NULL, now() - interval '1 day'),
  ('usr-seed-14', 'ben.seed@example.com', 'Ben Seed', NULL, now() - interval '1 day'),
  ('usr-seed-15', 'yuki.seed@example.com', 'Yuki Seed', now() - interval '50 days', now() - interval '1 day'),
  ('usr-seed-16', 'noah.seed@example.com', 'Noah Seed', NULL, now() - interval '1 day'),
  ('usr-seed-17', 'ines.seed@example.com', 'Ines Seed', NULL, now() - interval '1 day'),
  ('usr-seed-18', 'kwame.seed@example.com', 'Kwame Seed', now() - interval '6 days', now() - interval '1 day'),
  ('usr-seed-19', 'mia.seed@example.com', 'Mia Seed', NULL, now() - interval '1 day'),
  ('usr-seed-20', 'erased.seed@example.com', 'Erin Erased', now() - interval '70 days', now() - interval '1 day'),
  -- Robin follows the calendar at one address and is a member at another
  -- (CiviCRM's contact 112), one supporter by their mobile; this one is blocked further down.
  ('usr-seed-22', 'robin.events@example.com', 'Robin Rivers', now() - interval '40 days', now() - interval '1 day'),
  -- Following the calendar since an hour ago: the newest contact.
  ('usr-seed-21', 'nia.seed@example.com', 'Nia Seed', now() - interval '1 hour', now() - interval '1 hour');
INSERT INTO luma_erased (user_id, erased_at) VALUES ('usr-seed-20', now() - interval '15 days');
INSERT INTO luma_import_state (list, full_pass_at, cursor) VALUES
  ('events', now() - interval '1 hour', ''),
  ('contacts', now() - interval '3 days', 'seed-cursor-page-4');

-- Registrations: a few long ago, nine in the week before last, six in the
-- last week (approved and not removed, as the dashboard counts them), plus
-- a waitlist, a decline, one awaiting approval and one removed.
INSERT INTO luma_guests (id, event_id, user_id, approval_status, registered_at, phone, postcode, utm_source, removed_at, changed_at) VALUES
  -- long ago
  ('gst-1', 'evt-fixture-past-london-march', 'usr-fixture-1', 'approved', now() - interval '260 days', '+447700900001', 'M1 1AE', 'brixton', NULL, now() - interval '30 days'),
  ('gst-2', 'evt-fixture-past-london-march', 'usr-fixture-2', 'approved', now() - interval '258 days', NULL, NULL, 'stratford', NULL, now() - interval '30 days'),
  ('gst-3', 'evt-fixture-past-glasgow-stall', 'usr-fixture-3', 'approved', now() - interval '275 days', NULL, 'G1 1AA', 'brixton', NULL, now() - interval '30 days'),
  ('gst-seed-yuki-march', 'evt-fixture-past-london-march', 'usr-seed-15', 'approved', now() - interval '255 days', NULL, 'SE1 7PB', NULL, NULL, now() - interval '30 days'),
  ('gst-seed-erased-march', 'evt-fixture-past-london-march', 'usr-seed-20', 'approved', now() - interval '255 days', NULL, NULL, NULL, now() - interval '15 days', now() - interval '15 days'),
  ('gst-seed-robin-march', 'evt-fixture-past-london-march', 'usr-seed-22', 'approved', now() - interval '254 days', '+447700900333', NULL, NULL, NULL, now() - interval '30 days'),
  -- the Manchester talk, 11 days ago: the week before last
  ('gst-seed-7-talk', 'evt-seed-manchester-talk', 'usr-seed-7', 'approved', now() - interval '13 days', '+447700900007', 'M4 1HQ', 'instagram', NULL, now() - interval '12 days'),
  ('gst-seed-8-talk', 'evt-seed-manchester-talk', 'usr-seed-8', 'approved', now() - interval '13 days', NULL, 'M20 2RN', 'instagram', NULL, now() - interval '12 days'),
  ('gst-seed-9-talk', 'evt-seed-manchester-talk', 'usr-seed-9', 'approved', now() - interval '12 days', '+447700900456', NULL, NULL, NULL, now() - interval '12 days'),
  ('gst-seed-10-talk', 'evt-seed-manchester-talk', 'usr-seed-10', 'approved', now() - interval '12 days', '+447700900010', 'SK4 1AA', 'poster', NULL, now() - interval '12 days'),
  ('gst-seed-11-talk', 'evt-seed-manchester-talk', 'usr-seed-11', 'approved', now() - interval '11 days', NULL, NULL, NULL, NULL, now() - interval '11 days'),
  ('gst-seed-12-talk', 'evt-seed-manchester-talk', 'usr-seed-12', 'approved', now() - interval '11 days', '+447700900012', 'M1 1AE', NULL, NULL, now() - interval '11 days'),
  ('gst-seed-13-training', 'evt-seed-online-training', 'usr-seed-13', 'approved', now() - interval '10 days', NULL, NULL, 'newsletter', NULL, now() - interval '10 days'),
  ('gst-seed-14-training', 'evt-seed-online-training', 'usr-seed-14', 'approved', now() - interval '9 days', NULL, 'BS1 1AA', 'newsletter', NULL, now() - interval '9 days'),
  ('gst-seed-3-training', 'evt-seed-online-training', 'usr-fixture-3', 'approved', now() - interval '8 days', NULL, 'G1 1AA', NULL, NULL, now() - interval '8 days'),
  -- the last week: the protest and the intro
  ('gst-fixture-1-protest', 'evt-fixture-london-protest', 'usr-fixture-1', 'approved', now() - interval '6 days', '+447700900001', 'm1 1ae', 'brixton', NULL, now() - interval '6 days'),
  ('gst-5', 'evt-fixture-london-protest', 'usr-fixture-5', 'approved', now() - interval '5 days', '+447700900005', NULL, NULL, NULL, now() - interval '5 days'),
  ('gst-seed-16-protest', 'evt-fixture-london-protest', 'usr-seed-16', 'approved', now() - interval '4 days', NULL, 'E1 6AN', 'tiktok', NULL, now() - interval '4 days'),
  ('gst-seed-17-protest', 'evt-fixture-london-protest', 'usr-seed-17', 'approved', now() - interval '3 days', NULL, NULL, 'tiktok', NULL, now() - interval '3 days'),
  ('gst-seed-18-intro', 'evt-fixture-online-intro', 'usr-seed-18', 'approved', now() - interval '2 days', NULL, NULL, NULL, NULL, now() - interval '2 days'),
  ('gst-seed-19-intro', 'evt-fixture-online-intro', 'usr-seed-19', 'approved', now() - interval '1 day', NULL, 'LS1 1AA', NULL, NULL, now() - interval '1 day'),
  -- not counted: declined, waitlisted, awaiting approval, removed
  ('gst-4', 'evt-fixture-london-protest', 'usr-fixture-4', 'declined', now() - interval '5 days', NULL, NULL, 'brixton', NULL, now() - interval '5 days'),
  ('gst-fixture-2-intro', 'evt-fixture-online-intro', 'usr-fixture-2', 'waitlist', now() - interval '3 days', NULL, NULL, NULL, NULL, now() - interval '3 days'),
  ('gst-seed-9-protest', 'evt-fixture-london-protest', 'usr-seed-9', 'pending_approval', now() - interval '1 day', NULL, NULL, NULL, NULL, now() - interval '1 day'),
  ('gst-seed-11-protest', 'evt-fixture-london-protest', 'usr-seed-11', 'approved', now() - interval '4 days', NULL, NULL, NULL, now() - interval '2 days', now() - interval '2 days');

-- Opt-outs: some in the last week, one the week before, one long ago,
-- each by Luma's webhook but Ahmed's; Sam unsubscribed and then subscribed
-- again. Each stops Luma's texts to the
-- number its Luma account gave as well: Pat's two hours after the
-- PauseCon room change text reached her, Tom's between broadcasts being
-- written and sent, so they skipped him (the broadcasts, at the end).
INSERT INTO opt_outs (address, list, source, source_ref, unsubscribed_at, resubscribed_at) VALUES
  ('pat.fixture@example.com', 'events', 'luma-webhook', 'seed-unsubscribe-pat', now() - interval '3 days' + interval '2 hours', NULL),
  ('tom.seed@example.com', 'events', 'luma-webhook', 'seed-unsubscribe-tom', now() - interval '6 days 12 hours', NULL),
  ('yuki.seed@example.com', 'events', 'luma-webhook', 'seed-unsubscribe-yuki', now() - interval '10 days', NULL),
  ('erased.seed@example.com', 'events', 'luma-webhook', 'seed-unsubscribe-erased', now() - interval '60 days', NULL),
  ('sam.fixture@example.com', 'events', 'luma-webhook', 'seed-unsubscribe-sam', now() - interval '20 days', now() - interval '17 days'),
  -- Gone from Luma's list of contacts with no webhook, as after a removal: the contacts pass noticed.
  ('ahmed.seed@example.com', 'events', 'luma-contacts', 'usr-seed-12 seed-pass', now() - interval '1 day', NULL);

-- ------------------------------------------------------ CiviCRM contacts

-- The UK chapter contacts civicrm-contacts.json holds, by the same IDs and
-- values, so a pull there changes nothing, as first pulled two days ago:
-- Jane on both lists; Owen never opted in, having left "Keep me informed"
-- unticked; Rhea on the newsletter but with "No bulk emails";
-- Kit unsubscribed from the newsletter yesterday, an opt-out from CiviCRM;
-- Tom, who joined before June, never opted in, with "Do not phone" on their
-- number; Gil, gone from the chapter since yesterday; Casey, on hold, which
-- blocks the address; Sasha, on the newsletter, a volunteer with a number;
-- Mara, who joined three days ago to lead, on both lists; and Lee and
-- Robin, who joined before June, never opted in. Jane, Tom and Lee are also
-- a Luma guest or a letter writer. Erin's contact, erased with her, is
-- skipped.
INSERT INTO civicrm_contacts (contact_id, airtable_id, email, first_name, last_name, city, postal_code, joined_date,
  intent, phone, on_hold, on_hold_since, no_bulk_email, no_bulk_email_since,
  do_not_email, do_not_email_since, do_not_phone, do_not_phone_since, do_not_sms, do_not_sms_since,
  newsletter, newsletter_since, volunteer_updates, volunteer_updates_since, first_seen_at, gone_at)
SELECT c.id, c.airtable_id, c.email, c.first_name, c.last_name, c.city, c.postal_code, c.joined_date::date, c.intent,
  c.phone, c.on_hold, f, c.no_bulk, f, c.no_email, f, c.no_phone, f, c.no_sms, f,
  c.newsletter, coalesce(now() - c.newsletter_ago, f), c.volunteer, f, f, now() - c.gone_ago
FROM (VALUES
  (101, 'recMemberJane', 'jane.fixture@example.com', 'Jane', 'Fixture', 'Manchester', 'M1 1AE', '2026-09-12', 'volunteer', NULL, false, false, false, false, false, 'subscribed', NULL::interval, 'subscribed', NULL::interval),
  (103, 'recMemberOwen', 'owen.member@example.com', 'Owen', 'Member', 'Bristol', NULL, '2026-10-06', 'act_now', NULL, false, false, true, false, false, 'not_opted_in', NULL, 'not_on_list', NULL),
  (104, 'recMemberRhea', 'rhea.member@example.com', 'Rhea', 'Member', 'Cardiff', NULL, '2026-07-10', 'keep_informed', NULL, false, true, false, false, false, 'subscribed', NULL, 'not_on_list', NULL),
  (105, 'recMemberKit', 'kit.member@example.com', 'Kit', 'Member', 'Oxford', 'OX1 1AA', '2026-03-03', 'volunteer', NULL, false, false, false, false, false, 'unsubscribed', interval '1 day', 'subscribed', NULL),
  (106, 'recMemberTom', 'tom.seed@example.com', 'Tom', 'Seed', 'London', NULL, '2024-11-03', NULL, '+447700900456', false, false, false, true, true, 'not_opted_in', NULL, 'not_on_list', NULL),
  (107, 'recMemberGil', 'gil.member@example.com', 'Gil', 'Member', 'Leeds', 'LS1 1AA', '2026-08-01', 'act_now', NULL, false, false, false, false, false, 'subscribed', NULL, 'not_on_list', interval '1 day'),
  (108, NULL, 'casey.chapter@example.com', 'Casey', 'Chapter', 'Glasgow', 'G1 1AA', '2026-10-20', 'none', NULL, true, false, false, false, false, 'subscribed', NULL, 'not_on_list', NULL),
  (109, NULL, 'sasha.chapter@example.com', 'Sasha', 'Chapter', 'Belfast', NULL, '2026-10-01', 'volunteer', '+447700900987', false, false, false, false, false, 'subscribed', NULL, 'not_on_list', NULL),
  (110, 'recMemberMara', 'mara.member@example.com', 'Mara', 'Member', 'London', NULL, '2026-10-13', 'lead', '+447700900123', false, false, false, false, false, 'subscribed', NULL, 'subscribed', NULL),
  (111, 'recMemberLee', 'lee.letter@example.com', 'Lee', 'Letter', 'Bristol', 'BS1 1AA', '2025-11-29', NULL, NULL, false, false, false, false, false, 'not_opted_in', NULL, 'not_on_list', NULL),
  (112, 'recMemberRobin', 'robin.rivers@example.com', 'Robin', 'Rivers', 'Leeds', NULL, '2026-05-01', 'keep_informed', '+447700900333', false, false, false, false, false, 'not_opted_in', NULL, 'not_on_list', NULL)
) c (id, airtable_id, email, first_name, last_name, city, postal_code, joined_date, intent, phone, on_hold, no_bulk, no_email,
  no_phone, no_sms, newsletter, newsletter_ago, volunteer, gone_ago)
CROSS JOIN (SELECT now() - interval '2 days' AS f) first;
INSERT INTO civicrm_erased (contact_id, erased_at) VALUES (199, now() - interval '15 days');
-- The number of someone erased, which a WhatsApp group's upload holds back.
INSERT INTO whatsapp_erased (number_hash) VALUES (whatsapp_number_hash('+447700900999'));
-- The email of someone erased, which a bulk upload holds back.
INSERT INTO email_erased (email_hash) VALUES (email_hash('gone.erased@example.com'));
-- Sasha pressed Stop everything on the contact preferences page
-- (stopEverything): every bulk email, and every text and call to her
-- number, one group, which Restart undoes.
INSERT INTO opt_outs (address, list, way, source, source_ref, unsubscribed_at) VALUES
  ('sasha.chapter@example.com', 'bulk', 'email', 'preferences',
   'preferences stop-all seed-sasha email bulk sasha.chapter@example.com', now() - interval '1 day'),
  ('+447700900987', 'all', 'text', 'preferences',
   'preferences stop-all seed-sasha text all +447700900987', now() - interval '1 day'),
  ('+447700900987', 'all', 'call', 'preferences',
   'preferences stop-all seed-sasha call all +447700900987', now() - interval '1 day');
INSERT INTO opt_outs (address, list, way, source, source_ref, unsubscribed_at)
SELECT email, 'newsletter', 'email', 'civicrm', contact_id || ' newsletter ' || newsletter_since, newsletter_since
FROM civicrm_contacts WHERE newsletter = 'unsubscribed';
INSERT INTO one_off_erased (account, gmail_message_id, rfc_sha256, erased_at) VALUES ('policy@pauseai.uk', 'gmailErased', encode(sha256('erased@example.com'::bytea), 'hex'), now() - interval '15 days');

-- --------------------------------------------------------------- places

-- Where postcodes.io placed the postcodes and towns above, as the hourly
-- lookup stores them; the test postcodes it doesn't know.
INSERT INTO postcode_places (postcode, latitude, longitude, place, region) VALUES
  ('BS11AA', 51.4545, -2.5879, 'Bristol, City of', 'england'),
  ('E16AN', 51.5205, -0.0726, 'Tower Hamlets', 'england'),
  ('E151AA', 51.5413, -0.0039, 'Newham', 'england'),
  ('EC1A1BB', 51.5202, -0.0978, 'City of London', 'england'),
  ('G11AA', 55.8609, -4.249, 'Glasgow City', 'scotland'),
  ('HU11AA', 53.7443, -0.3326, 'Kingston upon Hull, City of', 'england'),
  ('LE11AA', 52.6345, -1.13, 'Leicester', 'england'),
  ('LS11AA', 53.797, -1.5492, 'Leeds', 'england'),
  ('LS27EY', 53.8079, -1.5566, 'Leeds', 'england'),
  ('M11AE', 53.4794, -2.2353, 'Manchester', 'england'),
  ('M41HQ', 53.484, -2.237, 'Manchester', 'england'),
  ('M202RN', 53.4317, -2.2303, 'Manchester', 'england'),
  ('NR11AA', 52.6286, 1.2925, 'Norwich', 'england'),
  ('OX11AA', 51.752, -1.2577, 'Oxford', 'england'),
  ('SE17PB', 51.5007, -0.1167, 'Lambeth', 'england'),
  ('SK41AA', 53.4106, -2.1575, 'Stockport', 'england'),
  ('YO17HH', 53.9617, -1.0817, 'York', 'england'),
  ('SW1A1AA', 51.501009, -0.141588, 'Westminster', 'england'),
  ('ZZ99ZB', NULL, NULL, NULL, NULL),
  ('ZZ99ZH', NULL, NULL, NULL, NULL),
  ('ZZ99ZN', NULL, NULL, NULL, NULL),
  ('ZZ99ZS', NULL, NULL, NULL, NULL),
  ('ZZ99ZZ', NULL, NULL, NULL, NULL);
-- And each one's constituency, where a fixture MP has it.
UPDATE postcode_places SET constituency_checked = true,
  constituency = CASE postcode WHEN 'EC1A1BB' THEN 'Cities of London and Westminster' WHEN 'M11AE' THEN 'Manchester Central' END;
INSERT INTO named_places (name, latitude, longitude, place, region) VALUES
  ('manchester', 53.4794, -2.2453, 'Manchester', 'england'),
  ('london', 51.5072, -0.1276, 'London', 'england'),
  ('bristol', 51.4545, -2.5879, 'Bristol', 'england'),
  ('cardiff', 51.4816, -3.1791, 'Cardiff', 'wales'),
  ('oxford', 51.752, -1.2577, 'Oxford', 'england'),
  ('leeds', 53.7997, -1.5492, 'Leeds', 'england'),
  ('glasgow', 55.8642, -4.2518, 'Glasgow', 'scotland'),
  ('leicester', 52.6369, -1.1398, 'Leicester', 'england');
-- The calendar's tags: big days and online events, which say nothing of where people live.
UPDATE luma_events SET tags = '{Big events,London}' WHERE id IN ('evt-fixture-past-london-march', 'evt-fixture-london-protest');
UPDATE luma_events SET tags = '{Online}' WHERE id IN ('evt-seed-online-training', 'evt-fixture-online-intro', 'evt-fixture-private-planning', 'evt-fixture-past-members-meeting');
UPDATE luma_events SET tags = '{Scotland}' WHERE id IN ('evt-fixture-past-glasgow-stall', 'evt-fixture-scotland-meeting');
UPDATE luma_events SET tags = '{Manchester}' WHERE id IN ('evt-seed-manchester-talk', 'evt-fixture-manchester-social');
UPDATE luma_events SET tags = '{Oxford}' WHERE id = 'evt-fixture-oxford-talk';
UPDATE luma_events SET tags = '{West of England}' WHERE id = 'evt-fixture-bristol-leafleting';
UPDATE luma_events SET tags = '{Leicester}' WHERE id = 'evt-fixture-leicester-meetup';
-- Taken off Luma: the import found it gone from the calendar.
UPDATE luma_events SET removed_at = now() - interval '3 days' WHERE id = 'evt-seed-cancelled-picnic';
-- An event in a town the calendar has no tag for, so the import couldn't tell how to tag it, and asked staff to.
INSERT INTO luma_events (id, name, url, start_at, access, location, latitude, longitude, location_type, tags, tags_checked_at, first_seen_at, changed_at)
VALUES ('evt-seed-norwich-meetup', 'PauseAI Norwich meetup', 'seed-norwich-meetup', now() + interval '18 days', 'manage',
  '{"city": "Norwich", "region": "England", "country": "United Kingdom"}', 52.6309, 1.2974, 'offline', '{}',
  now() - interval '2 hours', now() - interval '2 hours', now() - interval '2 hours');
-- Each made on Luma six weeks before it starts, and seen by the import no earlier.
UPDATE luma_events SET created_at = start_at - interval '42 days';
UPDATE luma_events SET first_seen_at = greatest(first_seen_at, created_at);
-- A conference's events, PauseCon's: five over four days, a few months
-- off, made on Luma a month ago and private for now. The panel's guests
-- need approval. A few people have registered, some for several days, and
-- three wait for a place at the panel, Jane, with the most history, among
-- them: all three weeks ago, so the
-- dashboard's fortnight of registrations is the other events'.
INSERT INTO luma_events (id, name, url, start_at, access, location, latitude, longitude, location_type, tags, visibility, require_approval, created_at, first_seen_at, changed_at, guests_synced_at)
SELECT 'evt-seed-pausecon-' || e.day, e.name, 'seed-pausecon-' || e.day, date_trunc('day', now()) + e.starts, 'manage',
  '{"address": "Friends House", "city": "London"}', 51.5007, -0.1268, 'offline', '{London}', 'private', e.day = 'panel',
  now() - interval '30 days', now() - interval '30 days', now() - interval '30 days', now() - interval '1 hour'
FROM (VALUES
  ('saturday', 'PauseCon: training and canvassing', interval '87 days 10 hours'),
  ('sunday', 'PauseCon: talks and workshops', interval '88 days 10 hours'),
  ('panel', 'PauseCon: special guest panel', interval '88 days 18 hours 30 minutes'),
  ('monday', 'PauseCon: talks, workshops and posters', interval '89 days 9 hours 30 minutes'),
  ('lobby', 'PauseCon: lobbying MPs in Parliament', interval '90 days 11 hours')
) e (day, name, starts);
INSERT INTO luma_guests (id, event_id, user_id, approval_status, registered_at, changed_at)
SELECT 'gst-seed-pausecon-' || g.day || '-' || g.usr, 'evt-seed-pausecon-' || g.day, g.usr, g.status,
  now() - interval '21 days', now() - interval '21 days'
FROM (VALUES
  ('saturday', 'usr-fixture-1', 'approved'),
  ('saturday', 'usr-fixture-3', 'approved'),
  ('saturday', 'usr-fixture-5', 'approved'),
  ('sunday', 'usr-fixture-1', 'approved'),
  ('sunday', 'usr-fixture-3', 'approved'),
  ('panel', 'usr-fixture-1', 'pending_approval'),
  ('panel', 'usr-fixture-3', 'pending_approval'),
  ('panel', 'usr-fixture-5', 'pending_approval'),
  ('monday', 'usr-fixture-5', 'approved'),
  ('lobby', 'usr-fixture-1', 'approved'),
  ('lobby', 'usr-fixture-2', 'approved')
) g (day, usr, status);
-- The lobby asks what a lobbying day does, a postcode and the first line of
-- an address, and one thing more. Jane answered both; Sam, who lives
-- abroad, gave neither.
UPDATE luma_events SET questions = '{"What''s your postcode?", "First line of your address", "Discord handle"}'
  WHERE id = 'evt-seed-pausecon-lobby';
UPDATE luma_guests SET postcode = 'M1 1AE', address_first_line = '1 Example Street'
  WHERE id = 'gst-seed-pausecon-lobby-usr-fixture-1';
-- Hosts the import has read, and the questions each of those events asks:
-- the London protest three, as the Luma fixture has it, the rest none. The
-- hosts of those to come are the Luma fixture's
-- (lib/server/fixtures/outside-services.ts): the London protest's three, Sam,
-- Jane, who registered for it too, and one Luma has no name for; Alex for
-- each of the rest. Read two hours ago, so the next import reads them again.
-- Of those over, read the day before and never again: the past London march's, Jane, so it's
-- two rows on her page and one event in her count; the Glasgow stall's,
-- Alex; and the Manchester talk's, Omar.
INSERT INTO luma_event_hosts (event_id, user_id) VALUES
  ('evt-fixture-london-protest', 'usr-fixture-2'),
  ('evt-fixture-london-protest', 'usr-fixture-7'),
  ('evt-fixture-london-protest', 'usr-fixture-1'),
  ('evt-fixture-online-intro', 'usr-fixture-3'),
  ('evt-fixture-manchester-social', 'usr-fixture-3'),
  ('evt-fixture-scotland-meeting', 'usr-fixture-3'),
  ('evt-fixture-oxford-talk', 'usr-fixture-3'),
  ('evt-fixture-bristol-leafleting', 'usr-fixture-3'),
  ('evt-fixture-leicester-meetup', 'usr-fixture-3'),
  ('evt-fixture-past-london-march', 'usr-fixture-1'),
  ('evt-fixture-past-glasgow-stall', 'usr-fixture-3'),
  ('evt-seed-manchester-talk', 'usr-seed-7');
UPDATE luma_events SET hosts_synced_at = now() - interval '2 hours' WHERE start_at > now() AND removed_at IS NULL
  AND id LIKE 'evt-fixture-%';
UPDATE luma_events SET hosts_synced_at = start_at - interval '1 day'
  WHERE id IN ('evt-fixture-past-london-march', 'evt-fixture-past-glasgow-stall', 'evt-seed-manchester-talk');
UPDATE luma_events SET questions = CASE WHEN id = 'evt-fixture-london-protest'
  THEN '{"What''s your postcode?", "First line of your address", "Discord handle"}'::text[] ELSE '{}' END
  WHERE hosts_synced_at IS NOT NULL;
-- Jane was made a host of the London protest after its first read, so her
-- page dates it then, not when the event was made.
UPDATE luma_event_hosts SET added_at = now() - interval '3 days'
  WHERE event_id = 'evt-fixture-london-protest' AND user_id = 'usr-fixture-1';

-- Owners for some of our events, past and to come; the rest coming up have
-- none, so the events page shows them as needing one. One has its Google Doc.
INSERT INTO event_owners (event_id, owner, assigned_by, assigned_at) VALUES
  ('evt-fixture-past-london-march', 'jo@pauseai.uk', 'jo@pauseai.uk', now() - interval '260 days'),
  ('evt-seed-manchester-talk', 'samuel.whitlock@pauseai.uk', 'sync', now() - interval '20 days'),
  ('evt-fixture-london-protest', 'jo@pauseai.uk', 'sync', now() - interval '20 days'),
  ('evt-fixture-online-intro', 'samuel.whitlock@pauseai.uk', 'jo@pauseai.uk', now() - interval '6 days');
INSERT INTO event_docs (event_id, url, set_by, set_at) VALUES
  ('evt-fixture-london-protest', 'https://docs.google.com/document/d/fixture-protest-plan/edit', 'jo@pauseai.uk', now() - interval '10 days');

-- ------------------------------------------------- campaigns staff made

-- Jo's campaign, made on the staff site with no code, so its page is
-- /campaigns/ban-superintelligence, and its letter published.
INSERT INTO campaigns (slug, title, ask, created_by, created_at) VALUES
  ('ban-superintelligence', 'Ban superintelligence', NULL, 'jo@pauseai.uk', now() - interval '5 days');
INSERT INTO campaign_letters (campaign, subject, body, updated_by, updated_at, published_at, published_by) VALUES
  ('ban-superintelligence', 'Please back a ban on superintelligence',
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Dear "},{"type":"field","attrs":{"field":"salutation"}},{"type":"text","text":","}]},{"type":"paragraph","content":[{"type":"text","text":"As your constituent in "},{"type":"field","attrs":{"field":"constituency"}},{"type":"text","text":", I ask you to back a ban on building superintelligence."}]},{"type":"paragraph","content":[{"type":"field","attrs":{"field":"sender"}}]}]}',
    'jo@pauseai.uk', now() - interval '5 days', now() - interval '4 days', 'jo@pauseai.uk');

-- The campaign for PauseCon's lobby, which the page after signing up for
-- it leads each constituent to, its letter asking their MP to meet them.
INSERT INTO campaigns (slug, title, ask, created_by, created_at) VALUES
  ('parliament-lobby-mar-2027', 'Meet me in Parliament on 2 Mar 2027', NULL, 'jo@pauseai.uk', now() - interval '3 days');
INSERT INTO campaign_letters (campaign, subject, body, updated_by, updated_at, published_at, published_by) VALUES
  ('parliament-lobby-mar-2027', 'Will you meet me in Parliament on 2 March?',
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Dear "},{"type":"field","attrs":{"field":"salutation"}},{"type":"text","text":","}]},{"type":"paragraph","content":[{"type":"text","text":"As your constituent in "},{"type":"field","attrs":{"field":"constituency"}},{"type":"text","text":", I will be in Parliament on 2 March with PauseAI UK, and I would like to meet you there to talk about the risks of advanced AI."}]},{"type":"paragraph","content":[{"type":"field","attrs":{"field":"sender"}}]}]}',
    'jo@pauseai.uk', now() - interval '3 days', now() - interval '3 days', 'jo@pauseai.uk');

-- --------------------------------------------------------- conferences

-- PauseCon UK 2027, which Jo set up from its five events on Luma, with
-- beds from the night before the first to the night of the last.
INSERT INTO conferences (slug, name, nights, created_by, created_at)
SELECT 'pausecon-uk-2027', 'PauseCon UK 2027', array_agg(night::date ORDER BY night), 'jo@pauseai.uk', now() - interval '28 days'
FROM generate_series(date_trunc('day', now()) + interval '86 days', date_trunc('day', now()) + interval '90 days', interval '1 day') night;
INSERT INTO conference_events (conference_id, luma_event_id)
SELECT c.id, e.id FROM conferences c, luma_events e WHERE c.slug = 'pausecon-uk-2027' AND e.id LIKE 'evt-seed-pausecon-%';

-- -------------------------------------------------------------- letters

-- Letters to the test MPs in every state. Seven sent in the last week and
-- four the week before; two replied to this week and three the week before;
-- one bounce this week and two the week before. postmark_mailbox doubles as a
-- handle for the rows below.
CREATE TEMP TABLE seed_letters (hash text, postcode text, campaign text, sender text, email text, address text, sender_postcode text, consent boolean, subject text, status text, created interval, sent interval, replied interval) ON COMMIT DROP;
INSERT INTO seed_letters VALUES
  -- long ago
  ('old-jane', 'ZZ99ZZ', 'regulate-letter-pm', 'Jane Fixture', 'Jane.Fixture@example.com', '1 Fixture Street, Manchester', 'M1 1AE', true, 'Please back a pause on frontier AI', 'sent', '45 days', '45 days', '38 days'),
  ('old-yuki', 'ZZ99ZS', 'regulate-letter-pm', 'Yuki Seed', 'yuki.seed@example.com', '2 Seed Row, London', 'SE1 7PB', true, 'A pause before it''s too late', 'sent', '40 days', '40 days', NULL),
  ('old-gone', 'ZZ99ZZ', 'regulate-letter-pm', 'Priya Seed', 'priya.seed@example.com', '3 Seed Row, Manchester', 'M20 2RN', false, 'Frontier AI needs rules', 'sent', '30 days', '30 days', '27 days'),
  -- the week before last: four sent, three replied, two bounced
  ('prev-lee', 'ZZ99ZS', 'regulate-letter-pm', 'Lee Letter', 'lee.letter@example.com', '2 Fixture Road, Bristol', 'BS1 1AA', false, 'AI safety matters to your constituents', 'sent', '13 days', '13 days', '11 days'),
  ('prev-omar', 'ZZ99ZB', 'support-sobel-bill', 'Omar Seed', 'omar.seed@example.com', '4 Seed Row, Manchester', 'M4 1HQ', true, 'Back the Sobel bill', 'sent', '12 days', '12 days', '9 days'),
  ('prev-li', 'ZZ99ZZ', 'regulate-letter-pm', 'Li Seed', 'li.seed@example.com', '5 Seed Row, Stockport', 'SK4 1AA', true, 'Please support a pause', 'sent', '11 days', '11 days', '8 days'),
  ('prev-ahmed', 'ZZ99ZB', 'support-sobel-bill', 'Ahmed Seed', 'ahmed.seed@example.com', '6 Seed Row, Manchester', 'M1 1AE', false, 'The Sobel bill deserves your vote', 'sent', '9 days', '9 days', NULL),
  ('prev-bounce-1', 'ZZ99ZH', 'regulate-letter-pm', 'Bo Bounce', 'bo.bounce@example.com', '3 Fixture Lane, Leeds', 'LS1 1AA', true, 'Please support a pause', 'bounced', '12 days', '12 days', NULL),
  ('prev-bounce-2', 'ZZ99ZH', 'support-sobel-bill', 'Rosa Seed', 'rosa.seed@example.com', '7 Seed Row, Norwich', 'NR1 1AA', true, 'Back the bill', 'bounced', '10 days', '10 days', NULL),
  -- the last week: seven sent, two replied, one bounced, one not sent, one still sending, one complained about
  ('week-sam', 'ZZ99ZB', 'support-sobel-bill', 'Sam Fixture', 'sam.fixture@example.com', '4 Fixture Way, Stratford', 'E15 1AA', true, 'Back the Sobel bill', 'sent', '6 days', '6 days', '4 days'),
  ('week-ben', 'ZZ99ZZ', 'regulate-letter-pm', 'Ben Seed', 'ben.seed@example.com', '8 Seed Row, Bristol', 'BS1 1AA', true, 'A pause on frontier AI', 'sent', '6 days', '6 days', NULL),
  ('week-grace', 'ZZ99ZS', 'regulate-letter-pm', 'Grace Seed', 'grace.seed@example.com', '9 Seed Row, Oxford', 'OX1 1AA', false, 'Please act on AI risk', 'sent', '5 days', '5 days', '2 days'),
  ('week-kwame', 'ZZ99ZZ', 'regulate-letter-pm', 'Kwame Seed', 'kwame.seed@example.com', '10 Seed Row, Leicester', 'LE1 1AA', true, 'Regulate AI developers now', 'sent', '4 days', '4 days', NULL),
  ('week-mia', 'ZZ99ZB', 'support-sobel-bill', 'Mia Seed', 'mia.seed@example.com', '11 Seed Row, Leeds', 'LS1 1AA', true, 'Support the bill', 'sent', '3 days', '3 days', NULL),
  ('week-ines', 'ZZ99ZS', 'regulate-letter-pm', 'Ines Seed', 'ines.seed@example.com', '12 Seed Row, London', 'E1 6AN', false, 'AI and our future', 'sent', '2 days', '2 days', NULL),
  ('week-noah', 'ZZ99ZZ', 'regulate-letter-pm', 'Noah Seed', 'noah.seed@example.com', '13 Seed Row, London', 'E1 6AN', true, 'A pause, please', 'sent', '1 day', '1 day', NULL),
  ('week-bounce', 'ZZ99ZH', 'regulate-letter-pm', 'Cass Seed', 'cass.seed@example.com', '14 Seed Row, Leeds', 'LS2 7EY', true, 'Please support a pause', 'bounced', '3 days', '3 days', NULL),
  ('week-nora', 'ZZ99ZN', 'regulate-letter-pm', 'Nora Noaddress', 'nora@example.com', '5 Fixture Close, Norwich', 'NR1 1AA', false, 'A pause on frontier AI', 'not_sent', '2 days', NULL, NULL),
  ('week-sending', 'ZZ99ZZ', 'regulate-letter-pm', 'Sal Sending', 'sal.sending@example.com', '15 Seed Row, Hull', 'HU1 1AA', true, 'Regulate AI', 'sending', '20 minutes', NULL, NULL),
  ('week-spam', 'ZZ99ZS', 'regulate-letter-pm', 'Grumpy Gus', 'grumpy@example.com', '16 Seed Row, York', 'YO1 7HH', false, 'Stop AI', 'spam_complaint', '5 days', '5 days', NULL);
CREATE TEMP TABLE seeded_letters ON COMMIT DROP AS
SELECT nextval(pg_get_serial_sequence('letters', 'id')) AS id, s.* FROM seed_letters s;
INSERT INTO letters (id, kind, notable_person_id, status, created_at, sent_at, replied_at) OVERRIDING SYSTEM VALUE
SELECT s.id, 'supporter', p.id, s.status, now() - s.created, now() - s.sent + interval '4 seconds', now() - s.replied
FROM seeded_letters s JOIN politicians p ON p.test_postcode = s.postcode;
-- Each sender is a form entry with their letter's ID.
INSERT INTO form_entries (id, form, created_at, name, email, address_first_line, postcode, contact_consent) OVERRIDING SYSTEM VALUE
SELECT s.id, 'email-your-mp', l.created_at, s.sender, s.email, s.address, s.sender_postcode, s.consent
FROM seeded_letters s JOIN letters l ON l.id = s.id;
INSERT INTO letters_from_supporters (id, entry_id, campaign, subject, postmark_mailbox)
SELECT s.id, s.id, s.campaign, s.subject, 'seed-' || s.hash FROM seeded_letters s JOIN letters l ON l.id = s.id;
-- Most of the recent letters went to Airtable's two MPs, so the dashboard,
-- which leaves the test MPs out, counts them; the bounces stay on Bouncy's.
UPDATE letters SET notable_person_id = (SELECT id FROM notable_people WHERE airtable_id = 'recDummy')
WHERE id IN (SELECT id FROM letters_from_supporters WHERE postmark_mailbox IN ('seed-prev-lee', 'seed-prev-li', 'seed-week-ben', 'seed-week-kwame', 'seed-week-noah'));
UPDATE letters SET notable_person_id = (SELECT id FROM notable_people WHERE airtable_id = 'recPlaceholder')
WHERE id IN (SELECT id FROM letters_from_supporters WHERE postmark_mailbox IN ('seed-prev-omar', 'seed-week-sam', 'seed-week-grace', 'seed-week-mia'));
-- Gus's went to Rob Removed, who marked it as spam (below).
UPDATE letters SET notable_person_id = (SELECT id FROM notable_people WHERE airtable_id = 'recRemoved')
WHERE id IN (SELECT id FROM letters_from_supporters WHERE postmark_mailbox = 'seed-week-spam');
-- The seed letters, with their handles.
CREATE TEMP VIEW seed_letter_rows AS SELECT l.*, s.postmark_mailbox FROM letters l JOIN letters_from_supporters s USING (id) WHERE s.postmark_mailbox LIKE 'seed-%';

-- Their history: sending, then sent, then what followed.
INSERT INTO letter_events (letter_id, at, status, details) SELECT id, created_at, 'sending', '{}' FROM seed_letter_rows WHERE true;
INSERT INTO letter_events (letter_id, at, status, details) SELECT id, sent_at, 'sent', jsonb_build_object('to', (SELECT lower(email) FROM notable_people WHERE id = notable_person_id), 'messageId', 'seed-message-' || id) FROM seed_letter_rows WHERE sent_at IS NOT NULL;
INSERT INTO letter_events (letter_id, at, status, details) SELECT id, replied_at, 'replied', jsonb_build_object('from', 'The office of ' || (SELECT name FROM notable_people WHERE id = notable_person_id), 'to', postmark_mailbox || '@letters.pauseai.uk', 'backend', 'postmark') FROM seed_letter_rows WHERE replied_at IS NOT NULL;
INSERT INTO letter_events (letter_id, at, status, details) SELECT id, sent_at + interval '2 minutes', 'auto_reply', jsonb_build_object('from', 'Backy McTestface MP', 'to', postmark_mailbox || '@letters.pauseai.uk', 'subject', 'Out of office', 'backend', 'postmark') FROM seed_letter_rows WHERE postmark_mailbox IN ('seed-prev-ahmed', 'seed-week-mia');
INSERT INTO letter_events (letter_id, at, status, details) SELECT id, sent_at + interval '1 minute', 'bounced', '{"type": "HardBounce", "description": "The address does not exist"}' FROM seed_letter_rows WHERE status = 'bounced';
INSERT INTO letter_events (letter_id, at, status, details) SELECT id, sent_at + interval '3 hours', 'spam_complaint', jsonb_build_object('type', 'SpamComplaint', 'reason', 'Marked as spam', 'email', (SELECT lower(email) FROM notable_people WHERE id = notable_person_id)) FROM seed_letter_rows WHERE status = 'spam_complaint';

-- Replies kept whole, as the letters inbox keeps them: Polly Placeholder's to
-- her three answered letters, whose text is kept too; and Dora Dummy's to one
-- from before letters' text was kept, which says it isn't. Another of those
-- answered, Priya's, has its reply noted in its events and nothing kept.
UPDATE letters_from_supporters SET letter = jsonb_build_object('type', 'doc', 'content', jsonb_build_array(
  jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(jsonb_build_object('type', 'text', 'text', 'Dear Ms Placeholder,'))),
  jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(jsonb_build_object('type', 'text', 'text', 'Please support this. It matters to me and to many people here.')))))
WHERE postmark_mailbox IN ('seed-prev-omar', 'seed-week-sam', 'seed-week-grace');
INSERT INTO letter_replies (letter_id, account, gmail_message_id, gmail_thread_id, rfc_message_id, from_address, from_name,
  subject, at, from_us, from_supporter, blob_key, size)
SELECT r.id, 'fixture-letters@pauseai.uk', 'gmail-' || r.postmark_mailbox, 'thread-' || r.postmark_mailbox, r.postmark_mailbox || '-reply@parliament.example',
  lower(n.email), n.name, 'Re: ' || s.subject, r.replied_at, false, false, 'fixture/' || f.file || '.eml.gz', 512
FROM seed_letter_rows r JOIN letters_from_supporters s USING (id) JOIN notable_people n ON n.id = r.notable_person_id
  JOIN (VALUES ('seed-prev-omar', 'polly-reply-bill'), ('seed-week-sam', 'polly-reply-sobel'), ('seed-week-grace', 'polly-reply-ai'), ('seed-prev-li', 'dora-reply'))
    AS f (postmark_mailbox, file) ON f.postmark_mailbox = r.postmark_mailbox;

-- Every email that went out, or didn't: the letters, two forwarded replies,
-- staff login links, a bounce alert; one refused by a block, one that failed.
WITH v AS (SELECT nextval(pg_get_serial_sequence('sends', 'id')) AS id, *, 'postmark' AS provider FROM (
  SELECT sent_at, 'letter', id, (SELECT coalesce(email, '') FROM notable_people WHERE id = notable_person_id), 'sent', 'seed-message-' || id FROM seed_letter_rows WHERE sent_at IS NOT NULL
) AS v0 (at, purpose, letter_id, address, outcome, message_id)),
sent AS (INSERT INTO sends (id, at, purpose, letter_id, address, outcome, message_id, provider, went_as) OVERRIDING SYSTEM VALUE
  SELECT id, at, purpose, letter_id::bigint, address, outcome, message_id, provider, 'email' FROM v)
INSERT INTO email_sends (send_id, provider)
SELECT id, provider FROM v;
WITH v AS (SELECT nextval(pg_get_serial_sequence('sends', 'id')) AS id, *, 'postmark' AS provider FROM (
  SELECT replied_at + interval '1 minute', 'forwarded-reply', id, 'replies@pauseai.uk', 'sent', 'seed-forward-' || id FROM seed_letter_rows WHERE replied_at IS NOT NULL AND postmark_mailbox IN ('seed-week-sam', 'seed-week-grace')
) AS v0 (at, purpose, letter_id, address, outcome, message_id)),
sent AS (INSERT INTO sends (id, at, purpose, letter_id, address, outcome, message_id, provider, went_as) OVERRIDING SYSTEM VALUE
  SELECT id, at, purpose, letter_id::bigint, address, outcome, message_id, provider, 'email' FROM v)
INSERT INTO email_sends (send_id, provider)
SELECT id, provider FROM v;
WITH v AS (SELECT nextval(pg_get_serial_sequence('sends', 'id')) AS id, *, 'postmark' AS provider FROM (
  VALUES
    (now() - interval '3 days', 'staff-login', NULL, 'jo@pauseai.uk', 'sent', 'seed-login-jo'),
    (now() - interval '1 day', 'staff-login', NULL, 'samuel.whitlock@pauseai.uk', 'sent', 'seed-login-sam'),
    (now() - interval '3 days' + interval '5 minutes', 'staff-alert', NULL, 'admin@pauseai.uk', 'sent', 'seed-alert-bounce'),
    (now() - interval '1 day', 'letter', NULL, 'no-such-mailbox@pauseai.uk', 'refused', NULL),
    (now() - interval '8 days', 'letter', NULL, 'polly.placeholder.mp@parliament.uk', 'failed', NULL)
) AS v0 (at, purpose, letter_id, address, outcome, message_id)),
sent AS (INSERT INTO sends (id, at, purpose, letter_id, address, outcome, message_id, provider, went_as) OVERRIDING SYSTEM VALUE
  SELECT id, at, purpose, letter_id::bigint, address, outcome, message_id, provider, 'email' FROM v)
INSERT INTO email_sends (send_id, provider)
SELECT id, provider FROM v;

-- Delivery problems: the bounces that blocked Bouncy's address, Rob
-- Removed marking Gus's letter as spam, which blocked his address, as
-- recordProblem() (lib/server/email.ts) blocks whoever complained; a block
-- from the week before last on an MP's
-- old address, bouncing an email the site has no record of sending, so of
-- no type we know, and a bounce that blocked Polly's address until Jo
-- unblocked it (the audit log).
INSERT INTO email_problems (id, at, address, message_id, kind, reason, can_reset, details) OVERRIDING SYSTEM VALUE VALUES
  (1, now() - interval '12 days' + interval '1 minute', 'no-such-mailbox@pauseai.uk', NULL, 'hard', 'The address does not exist', true, '{"type": "HardBounce"}'),
  (2, now() - interval '10 days' + interval '1 minute', 'no-such-mailbox@pauseai.uk', NULL, 'hard', 'The address does not exist', true, '{"type": "HardBounce"}'),
  (3, now() - interval '9 days', 'gordon.gone.mp@parliament.uk', 'not-sent-by-the-site', 'hard', 'Mailbox closed', true, '{"type": "HardBounce"}'),
  (4, now() - interval '5 days' + interval '3 hours', 'rob.removed.mp@parliament.uk', NULL, 'complaint', 'Marked as spam', false, '{"type": "SpamComplaint"}'),
  (5, now() - interval '4 days', 'polly.placeholder.mp@parliament.uk', NULL, 'hard', '550 5.4.1 Recipient address rejected: Access denied. For more information see https://aka.ms/EXOSmtpErrors [AB1CDEF000123GH.eurprd01.prod.outlook.com 2026-10-12T09:14:03.232Z 08DE0000000000AA]', true, '{"type": "HardBounce"}'),
  (6, now() - interval '3 days' + interval '1 minute', 'no-such-mailbox@pauseai.uk', NULL, 'hard', 'The address does not exist', true, '{"type": "HardBounce"}');
UPDATE email_problems p SET message_id = 'seed-message-' || l.id FROM seed_letter_rows l WHERE l.postmark_mailbox = 'seed-prev-bounce-1' AND p.id = 1;
UPDATE email_problems p SET message_id = 'seed-message-' || l.id FROM seed_letter_rows l WHERE l.postmark_mailbox = 'seed-prev-bounce-2' AND p.id = 2;
UPDATE email_problems p SET message_id = 'seed-message-' || l.id FROM seed_letter_rows l WHERE l.postmark_mailbox = 'seed-week-spam' AND p.id = 4;
UPDATE email_problems p SET message_id = 'seed-message-' || l.id FROM seed_letter_rows l WHERE l.postmark_mailbox = 'seed-week-bounce' AND p.id = 6;
-- Blocked: Bouncy's address by the first bounce, Gordon's by his, Rob's by
-- his complaint; Polly's no longer.
INSERT INTO email_blocks (address, problem_id) VALUES
  ('no-such-mailbox@pauseai.uk', 1),
  ('gordon.gone.mp@parliament.uk', 3),
  ('rob.removed.mp@parliament.uk', 4);

-- A letter from the letters inbox, long ago, so it counts in neither week:
-- Pat's proxy and the test MP's; the letter as sent, and the draft it was
-- written from; her copy; the office's acknowledgement and reply to her
-- proxy, kept whole (lib/server/fixtures/letter-replies/) and relayed to her.
INSERT INTO proxies (tag, supporter_email, created_at) VALUES ('pat.proxy', 'pat.proxy@example.com', now() - interval '50 days');
INSERT INTO proxies (tag, notable_person_id, created_at)
SELECT 'testy.mctestface.mp', id, now() - interval '50 days' FROM politicians WHERE test_postcode = 'ZZ99ZZ';
CREATE TEMP TABLE seed_proxied ON COMMIT DROP AS SELECT nextval(pg_get_serial_sequence('letters', 'id')) AS id;
INSERT INTO letters (id, kind, notable_person_id, status, created_at, sent_at, replied_at) OVERRIDING SYSTEM VALUE
SELECT s.id, 'supporter', p.id, 'sent', now() - interval '50 days', now() - interval '50 days', now() - interval '48 days'
FROM seed_proxied s, politicians p WHERE p.test_postcode = 'ZZ99ZZ';
INSERT INTO form_entries (id, form, created_at, name, email, address_first_line, postcode, contact_consent) OVERRIDING SYSTEM VALUE
SELECT id, 'email-your-mp', now() - interval '50 days', 'Pat Proxy', 'pat.proxy@example.com', '17 Seed Row, Leeds', 'LS1 1AA', true
FROM seed_proxied;
INSERT INTO letters_from_supporters (id, entry_id, campaign, subject, proxy_id, letter, draft, draft_approximate, own_words, copy_state)
SELECT s.id, s.id, 'regulate-letter-pm', 'Please back a pause on frontier AI', (SELECT id FROM proxies WHERE tag = 'pat.proxy'),
  '{"type": "doc", "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Dear Mr McTestface,"}]}, {"type": "paragraph", "content": [{"type": "text", "text": "Please back a pause on frontier AI. My children ask me about it every week."}]}, {"type": "paragraph", "content": [{"type": "text", "text": "Pat Proxy"}]}]}',
  E'Dear Mr McTestface,\n\nPlease back a pause on frontier AI. It is the most urgent issue of our time.\n\nPat Proxy',
  false, 0.4, 'sent'
FROM seed_proxied s;
WITH v AS (SELECT nextval(pg_get_serial_sequence('sends', 'id')) AS id, * FROM (
  SELECT now() - interval '50 days', 'letter', id, 'test-mp@parliament.example', 'sent', 'gmail-seed-proxied-letter', 'gmail',
    'fixture-letters@pauseai.uk', 'fixture-proxied-letter@pauseai.uk', 'thread-seed-proxied'
  FROM seed_proxied
  UNION ALL
  SELECT now() - interval '50 days', 'letter-copy', id, 'pat.proxy@example.com', 'sent', 'gmail-seed-proxied-copy', 'gmail',
    'fixture-letters@pauseai.uk', 'fixture-proxied-copy@pauseai.uk', 'thread-seed-proxied-copy'
  FROM seed_proxied
  UNION ALL
  SELECT now() - interval '48 days', 'relay', id, 'pat.proxy@example.com', 'sent', 'gmail-seed-proxied-relay', 'gmail',
    'fixture-letters@pauseai.uk', 'fixture-proxied-relay@pauseai.uk', 'thread-seed-proxied-copy'
  FROM seed_proxied
) AS v0 (at, purpose, letter_id, address, outcome, message_id, provider, sender, rfc_message_id, gmail_thread_id)),
sent AS (INSERT INTO sends (id, at, purpose, letter_id, address, outcome, message_id, provider, went_as) OVERRIDING SYSTEM VALUE
  SELECT id, at, purpose, letter_id::bigint, address, outcome, message_id, provider, 'email' FROM v)
INSERT INTO email_sends (send_id, provider, sender, rfc_message_id, gmail_thread_id)
SELECT id, provider, sender, rfc_message_id, gmail_thread_id FROM v;
INSERT INTO letter_replies (letter_id, account, gmail_message_id, gmail_thread_id, rfc_message_id, from_address, from_name,
  subject, at, from_us, from_supporter, blob_key, size)
SELECT id, 'fixture-letters@pauseai.uk', 'gmail-seed-office-reply', 'thread-seed-office-reply', 'fixture-office-reply@parliament.example',
  'test-mp@parliament.example', 'Testy McTestface MP', 'Re: Please back a pause on frontier AI', now() - interval '48 days',
  false, false, 'fixture/office-reply-to-proxy.eml.gz', 512
FROM seed_proxied;
INSERT INTO letter_relays (letter_id, reply_id, to_supporter, status, created_at, sent_at, rfc_message_id)
SELECT s.id, r.id, true, 'sent', now() - interval '48 days', now() - interval '48 days', 'fixture-proxied-relay@pauseai.uk'
FROM seed_proxied s JOIN letter_replies r ON r.letter_id = s.id;
INSERT INTO letter_events (letter_id, at, status, details)
SELECT id, now() - interval '50 days', 'sent', '{"from": "\"Pat Proxy (via PauseAI)\" <fixture-letters+pat.proxy@pauseai.uk>", "to": "test-mp@parliament.example", "backend": "gmail", "account": "fixture-letters@pauseai.uk"}'::jsonb FROM seed_proxied
UNION ALL
SELECT id, now() - interval '50 days', 'copy_sent', '{"from": "\"Pat Proxy (via PauseAI)\" <fixture-letters+pat.proxy@pauseai.uk>", "to": "pat.proxy@example.com", "replyTo": "\"Testy McTestface MP (via PauseAI)\" <fixture-letters+testy.mctestface.mp@pauseai.uk>", "backend": "gmail", "account": "fixture-letters@pauseai.uk"}'::jsonb FROM seed_proxied
UNION ALL
SELECT id, now() - interval '48 days', 'replied', '{"from": "test-mp@parliament.example", "name": "Testy McTestface MP", "to": "fixture-letters+pat.proxy@pauseai.uk", "gmailMessageId": "gmail-seed-office-reply", "backend": "gmail", "account": "fixture-letters@pauseai.uk"}'::jsonb FROM seed_proxied
UNION ALL
SELECT id, now() - interval '48 days', 'relayed', '{"from": "\"Testy McTestface MP (via PauseAI)\" <fixture-letters+testy.mctestface.mp@pauseai.uk>", "to": "pat.proxy@example.com", "messageId": "fixture-proxied-relay@pauseai.uk", "gmailMessageId": "gmail-seed-office-reply", "backend": "gmail", "account": "fixture-letters@pauseai.uk"}'::jsonb FROM seed_proxied;
-- Before the reply, the office's acknowledgement, of several paragraphs,
-- kept whole and relayed to her: the letter's page folds it to its first.
INSERT INTO letter_replies (letter_id, account, gmail_message_id, gmail_thread_id, rfc_message_id, from_address, from_name,
  subject, at, from_us, from_supporter, blob_key, size)
SELECT id, 'fixture-letters@pauseai.uk', 'gmail-seed-office-acknowledgement', 'thread-seed-office-acknowledgement',
  'fixture-office-acknowledgement@parliament.example', 'test-mp@parliament.example', 'Testy McTestface MP',
  'Automatic reply: Please back a pause on frontier AI', now() - interval '50 days' + interval '2 minutes',
  false, false, 'fixture/office-acknowledgement.eml.gz', 512
FROM seed_proxied;
INSERT INTO letter_relays (letter_id, reply_id, to_supporter, status, created_at, sent_at, rfc_message_id)
SELECT s.id, r.id, true, 'sent', r.at, r.at, 'fixture-proxied-acknowledgement-relay@pauseai.uk'
FROM seed_proxied s JOIN letter_replies r ON r.letter_id = s.id AND r.gmail_message_id = 'gmail-seed-office-acknowledgement';
INSERT INTO letter_events (letter_id, at, status, details)
SELECT id, now() - interval '50 days' + interval '2 minutes', 'auto_reply', '{"from": "test-mp@parliament.example", "name": "Testy McTestface MP", "to": "fixture-letters+pat.proxy@pauseai.uk", "gmailMessageId": "gmail-seed-office-acknowledgement", "backend": "gmail", "account": "fixture-letters@pauseai.uk"}'::jsonb FROM seed_proxied
UNION ALL
SELECT id, now() - interval '50 days' + interval '2 minutes', 'relayed', '{"from": "\"Testy McTestface MP (via PauseAI)\" <fixture-letters+testy.mctestface.mp@pauseai.uk>", "to": "pat.proxy@example.com", "messageId": "fixture-proxied-acknowledgement-relay@pauseai.uk", "gmailMessageId": "gmail-seed-office-acknowledgement", "backend": "gmail", "account": "fixture-letters@pauseai.uk"}'::jsonb FROM seed_proxied;

-- And Pat's letter to Signy, queued while the letters inbox was at its daily limit.
INSERT INTO proxies (tag, notable_person_id, created_at)
SELECT 'signy.mctestface.mp', id, now() - interval '50 days' FROM politicians WHERE test_postcode = 'ZZ99ZS';
CREATE TEMP TABLE seed_queued ON COMMIT DROP AS SELECT nextval(pg_get_serial_sequence('letters', 'id')) AS id;
INSERT INTO letters (id, kind, notable_person_id, status, created_at) OVERRIDING SYSTEM VALUE
SELECT s.id, 'supporter', p.id, 'queued', now() - interval '50 days' FROM seed_queued s, politicians p WHERE p.test_postcode = 'ZZ99ZS';
INSERT INTO form_entries (id, form, created_at, name, email, address_first_line, postcode, contact_consent) OVERRIDING SYSTEM VALUE
SELECT id, 'email-your-mp', now() - interval '50 days', 'Pat Proxy', 'pat.proxy@example.com', '17 Seed Row, Leeds', 'LS1 1AA', true
FROM seed_queued;
INSERT INTO letters_from_supporters (id, entry_id, campaign, subject, proxy_id, letter, draft, draft_approximate, own_words, copy_state)
SELECT s.id, s.id, 'support-sobel-bill', 'Back the Sobel bill', (SELECT id FROM proxies WHERE tag = 'pat.proxy'),
  '{"type": "doc", "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Dear Ms McTestface, please back the bill. Pat Proxy"}]}]}',
  'Dear Ms McTestface, please back the bill. Pat Proxy', true, 0, 'queued'
FROM seed_queued s;
INSERT INTO letter_events (letter_id, at, status, details) SELECT id, now() - interval '50 days', 'queued', '{"reason": "daily_limit"}' FROM seed_queued;

-- --------------------------------------------- letters from Airtable

-- Letters supporters sent through pauseai.info's old form, as they were
-- copied from Airtable: to the letter to the PM, with
-- consent; and to the liability and DeepMind letters, before the form asked,
-- when writing was the yes. No address, and no address of their own.
CREATE TEMP TABLE seed_web_form (airtable_id text, politician text, campaign text, sender text, email text, postcode text, consent boolean, subject text, sent interval) ON COMMIT DROP;
INSERT INTO seed_web_form VALUES
  ('recWebWendyFrontier', 'recPlaceholder', 'pauseai-info-frontier-ai', 'Wendy Webform', 'Wendy.Webform@example.com', 'EC1A 1BB', true, 'Please sign the letter on frontier AI', '31 days'),
  ('recWebWendyLiability', 'recDummy', 'pauseai-info-liability', 'Wendy Webform', 'wendy.webform@example.com', 'EC1A 1BB', false, 'AI companies should be liable', '450 days'),
  ('recWebDee', 'recDeparted', 'pauseai-info-deepmind', 'Dee Deepmind', 'dee.deepmind@example.com', 'M1 1AE', false, 'Dear Sir Demis', '460 days');
CREATE TEMP TABLE seeded_web_form ON COMMIT DROP AS
SELECT nextval(pg_get_serial_sequence('letters', 'id')) AS id, w.* FROM seed_web_form w;
INSERT INTO letters (id, kind, notable_person_id, status, created_at, sent_at) OVERRIDING SYSTEM VALUE
SELECT w.id, 'supporter', n.id, 'sent', now() - w.sent, now() - w.sent + interval '1 minute'
FROM seeded_web_form w JOIN notable_people n ON n.airtable_id = w.politician;
INSERT INTO form_entries (id, form, created_at, name, email, postcode, contact_consent) OVERRIDING SYSTEM VALUE
SELECT w.id, CASE WHEN b.before_box THEN 'web-form-before-box' ELSE 'web-form' END, l.created_at, w.sender, w.email,
  w.postcode, w.consent OR b.before_box
FROM seeded_web_form w JOIN letters l ON l.id = w.id
  -- The form had no consent box before 23 September 2026: a letter from then is a form of its own, and a yes.
  CROSS JOIN LATERAL (SELECT l.created_at < '2026-09-23' AND NOT w.consent AS before_box) b;
INSERT INTO letters_from_supporters (id, entry_id, campaign, subject, airtable_id)
SELECT w.id, w.id, w.campaign, w.subject, w.airtable_id FROM seeded_web_form w JOIN letters l ON l.id = w.id;
SELECT setval(pg_get_serial_sequence('form_entries', 'id'), (SELECT max(id) FROM form_entries));

-- An upload of paper sign-ups: one person imported, one held back. Forms from
-- five days ago, so the new supporter shows in the dashboard's week.
INSERT INTO signup_uploads (filename, signed_on, note, imported, held_back, uploaded_by, uploaded_at)
VALUES ('flyering.csv', current_date - 5, 'Flyering at Camden Town', 1, 1, 'jo@pauseai.uk', now() - interval '4 days');
WITH entry AS (
  INSERT INTO form_entries (form, created_at, name, email, postcode, contact_consent)
  VALUES ('paper-signup', current_date - 5 + time '12:00', 'Robin Flyer', 'robin.flyer@example.com', 'SE15', true)
  RETURNING id
)
INSERT INTO signup_upload_entries (entry_id, upload_id, new_entry) SELECT id, 1, true FROM entry;

-- ---------------------------------------------------- march sign-ups

-- Sign-ups for the march, as the route keeps them: Ben, who also wrote
-- to his MP, came by the newsletter's link, ticked the box and is on Luma's
-- list; Mo came by no link, didn't tick it, and Luma skipped them. Dana
-- signed up twice with one mobile, so is one supporter with two addresses,
-- each ticking the box; her old one is blocked further down.
WITH entries AS (
  INSERT INTO form_entries (form, created_at, name, email, phone, city, postcode, contact_consent, utm_source) VALUES
    ('march-2026-11', now() - interval '2 days', 'Ben Seed', 'ben.seed@example.com', '+447700900111', 'Bristol', 'BS1 1AA', true, 'nl'),
    ('march-2026-11', now() - interval '1 day', 'Mo March', 'mo.march@example.com', NULL, 'Leeds', NULL, false, NULL),
    ('march-2026-11', now() - interval '4 days', 'Dana Double', 'dana.old@example.com', '+447700900222', 'Leeds', 'LS1 1AA', true, NULL),
    ('march-2026-11', now() - interval '3 days', 'Dana Double', 'dana.double@example.com', '+447700900222', 'Leeds', 'LS1 1AA', true, NULL)
  RETURNING id, email
)
INSERT INTO form_entry_luma (entry_id, event_id, status)
SELECT id, 'evt-hfOj1RR5K1gBNEW', CASE WHEN email LIKE 'mo.%' THEN 'skipped' ELSE 'added' END FROM entries;

-- ------------------------------------------------ conference sign-ups

-- Sign-ups for PauseCon, as its form keeps them, three weeks ago, each
-- registered on Luma for the days they ticked. Jane asked for the panel and
-- a bed: Jo approved the bed, and she has sent her nights and the rest of
-- the accommodation form. She ticked the lobby, so gave her postcode and address. Alex asked
-- for the panel and a bed too, and waits for each. Pat asked for the panel
-- and no bed, with a French mobile. Sam registered for the lobby on Luma,
-- without the form, so has no sign-up.
WITH entries AS (
  INSERT INTO form_entries (form, created_at, name, email, phone, address_first_line, postcode, contact_consent) VALUES
    ('pausecon-london-2027', now() - interval '21 days', 'Jane Fixture', 'jane.fixture@example.com', '+447700900301', '1 Fixture Street', 'SW1A 1AA', true),
    ('pausecon-london-2027', now() - interval '21 days', 'Alex Fixture', 'alex.fixture@example.com', '+447700900302', NULL, NULL, false),
    ('pausecon-london-2027', now() - interval '21 days', 'Pat Fixture', 'pat.fixture@example.com', '+33700900303', NULL, NULL, false)
  RETURNING id, email, created_at
), registered AS (
  INSERT INTO form_entry_luma (entry_id, event_id, status)
  SELECT e.id, g.event_id, 'added' FROM entries e
  JOIN luma_people p ON p.email = e.email
  JOIN luma_guests g ON g.user_id = p.user_id AND g.event_id LIKE 'evt-seed-pausecon-%'
)
INSERT INTO conference_signups (conference_id, entry_id, answers, bed, bed_decided_by, bed_decided_at, nights, note)
SELECT c.id, e.id,
  (SELECT coalesce(jsonb_agg(jsonb_build_object('form', 'signup', 'at', e.created_at, 'question', a.question, 'answer', a.answer)
       || CASE WHEN a.fixed THEN '{"fixed": true}'::jsonb ELSE '{}' END ORDER BY a.n), '[]')
     FROM (VALUES
       (1, NULL, 'I have read and agree to follow the PauseAI code of conduct.', 'Yes', true),
       (2, 'jane', 'Do you live in the UK?', 'Yes', false),
       (3, 'jane', 'Do you have any access needs we should know about for the events?', 'Step-free access, please.', false),
       (4, NULL, 'Are you 18 or over?', 'Yes', true),
       (5, 'jane', 'How have you been involved with PauseAI before, if at all?', 'I host the London protests.', false),
       (5, 'alex', 'How have you been involved with PauseAI before, if at all?', 'I run the Manchester group.', false),
       (5, 'pat', 'How have you been involved with PauseAI before, if at all?', 'I came to the protest at Parliament.', false),
       (6, NULL, 'Why are you concerned about the development of AI?', 'Nobody knows how to control what the labs are racing to build.', false),
       (7, NULL, 'Why do you want to come to PauseCon?', 'To meet the others, and to hear the panel.', false),
       (8, NULL, 'I''ve signed up for the PauseAI march on Saturday 13 March 2027, or I can''t be in London that day.', 'Yes', true)
     ) a (n, who, question, answer, fixed) WHERE a.who IS NULL OR e.email LIKE a.who || '.%'),
  -- Jane's nights are four of the five the conference offers, missing the
  -- third, so her list has a gap in it.
  s.bed, s.decided_by, now() - s.decided, CASE WHEN s.bed = 'approved' THEN c.nights[1:2] || c.nights[4:5] END, s.note
FROM entries e
JOIN (VALUES
  ('jane.fixture@example.com', 'approved', 'jo@pauseai.uk', interval '14 days', 'Sharing with a friend who signs up later.'),
  ('alex.fixture@example.com', 'waiting', NULL, NULL, NULL),
  ('pat.fixture@example.com', NULL, NULL, NULL, NULL)
) s (email, bed, decided_by, decided, note) ON s.email = e.email
CROSS JOIN conferences c
WHERE c.slug = 'pausecon-uk-2027';

-- Jane's answers to the accommodation form, ten days ago, as its questions
-- word them.
UPDATE conference_signups s SET answers = s.answers || (
  SELECT jsonb_agg(jsonb_build_object('form', 'accommodation', 'at', now() - interval '10 days', 'question', a.question,
      'answer', a.answer) || CASE WHEN a.fixed THEN '{"fixed": true}'::jsonb ELSE '{}' END ORDER BY a.n)
  FROM (VALUES
    (1, 'Emergency contact name and phone number', 'Sam Fixture, 07700 900399', false),
    (2, 'Is there anyone you''d like to stay with?', 'Alex Fixture', false),
    (3, 'I understand that PauseAI is paying for my accommodation, and I confirm I will definitely come.', 'Yes', true)
  ) a (n, question, answer, fixed))
FROM form_entries f WHERE f.id = s.entry_id AND f.email = 'jane.fixture@example.com';

-- Jane signed the open letter to Cambridge too, by the address the seed
-- knows her by, so she's one supporter; and someone who filled in its form
-- hasn't used their link yet.
WITH entry AS (
  INSERT INTO form_entries (form, created_at, name, email, contact_consent)
  VALUES ('cambridge-open-letter', now() - interval '20 days', 'Jane Fixture', 'jane.fixture@example.com', false)
  RETURNING id
)
INSERT INTO open_letter_signatures (entry_id, college, role, show_name) SELECT id, 'Newnham', 'alumni', true FROM entry;
INSERT INTO open_letter_requests (token_hash, form, name, email, college, role, show_name, contact_consent, expires_at)
VALUES ('seed', 'cambridge-open-letter', 'Una Fixture', 'una.fixture@cam.ac.uk', 'Girton', 'undergraduate', false, false, now() + interval '7 days');

-- More sign-ups by the form, just now, asking for accommodation and not the
-- panel, each where Luma took them for Saturday, as the import hasn't run
-- since: Kim's and Robin's accommodation is approved, Kim's nights not sent
-- yet, so Kim has a nights form to fill in, and Robin has sent every night
-- the conference offers; Chris's is declined; Max's waits. Made last of all,
-- so no other supporter's ID moves.
WITH entries AS (
  INSERT INTO form_entries (form, created_at, name, email, phone, contact_consent) VALUES
    ('pausecon-london-2027', now(), 'Kim Fixture', 'kim.fixture@example.com', '+447700900304', true),
    ('pausecon-london-2027', now(), 'Robin Fixture', 'robin.fixture@example.com', '+447700900305', false),
    ('pausecon-london-2027', now(), 'Chris Fixture', 'chris.fixture@example.com', '+447700900306', false),
    ('pausecon-london-2027', now(), 'Max Fixture', 'max.fixture@example.com', '+447700900307', true)
  RETURNING id, email, created_at
), registered AS (
  INSERT INTO form_entry_luma (entry_id, event_id, status)
  SELECT e.id, 'evt-seed-pausecon-saturday', 'added' FROM entries e
)
INSERT INTO conference_signups (conference_id, entry_id, answers, bed, bed_decided_by, bed_decided_at, nights)
SELECT c.id, e.id,
  (SELECT jsonb_agg(jsonb_build_object('form', 'signup', 'at', e.created_at, 'question', a.question, 'answer', a.answer)
       || CASE WHEN a.fixed THEN '{"fixed": true}'::jsonb ELSE '{}' END ORDER BY a.n)
     FROM (VALUES
       (1, 'I have read and agree to follow the PauseAI code of conduct.', 'Yes', true),
       (2, 'Are you 18 or over?', 'Yes', true),
       (3, 'How have you been involved with PauseAI before, if at all?', 'I hand out flyers at our stalls.', false),
       (4, 'Why are you concerned about the development of AI?', 'Nobody knows how to control what the labs are racing to build.', false),
       (5, 'Why do you want to come to PauseCon?', 'To learn to lobby my MP.', false)
     ) a (n, question, answer, fixed)),
  s.bed, s.decided_by, CASE WHEN s.decided_by IS NOT NULL THEN now() END,
  CASE WHEN e.email = 'robin.fixture@example.com' THEN c.nights END
FROM entries e
JOIN (VALUES
  ('kim.fixture@example.com', 'approved', 'jo@pauseai.uk'),
  ('robin.fixture@example.com', 'approved', 'jo@pauseai.uk'),
  ('chris.fixture@example.com', 'declined', 'jo@pauseai.uk'),
  ('max.fixture@example.com', 'waiting', NULL)
) s (email, bed, decided_by) ON s.email = e.email
CROSS JOIN conferences c
WHERE c.slug = 'pausecon-uk-2027';

-- PauseAI's emails, as they were copied from Airtable's Emails table:
-- one of each mailing, personalised or not, the DeepMind letter's by its title, as it has no box.
CREATE TEMP TABLE seed_emails (airtable_id text, politician text, mailing text, personalised boolean, sent interval) ON COMMIT DROP;
INSERT INTO seed_emails VALUES
  ('recEmailCsrb', 'recDummy', 'CSRB Iqbal Amendment', false, '138 days'),
  ('recEmailEdinburghPolly', 'recPlaceholder', 'Edinburgh Conference Nov 26 Invitation', true, '25 days'),
  ('recEmailEdinburghMorag', 'recMorag', 'Edinburgh Conference Nov 26 Invitation', false, '25 days'),
  ('recEmailBenLake', 'recDummy', 'Ben Lake October 2026 Debate', false, '11 days'),
  ('recEmailDocumentary', 'recDummy', 'Documentary Invitation', false, '420 days'),
  ('recEmailWestminster', 'recPlaceholder', 'Westminster Hall Debate Invitation', true, '390 days'),
  ('recEmailDeepMind', 'recPlaceholder', 'DeepMind letter', true, '470 days');
CREATE TEMP TABLE seeded_emails ON COMMIT DROP AS
SELECT nextval(pg_get_serial_sequence('letters', 'id')) AS id, e.* FROM seed_emails e;
INSERT INTO letters (id, kind, notable_person_id, status, created_at, sent_at) OVERRIDING SYSTEM VALUE
SELECT e.id, 'pauseai', n.id, 'sent', now() - e.sent, now() - e.sent
FROM seeded_emails e JOIN notable_people n ON n.airtable_id = e.politician;
INSERT INTO letters_from_pauseai (id, mailing_id, airtable_id, personalised)
SELECT e.id, m.id, e.airtable_id, e.personalised FROM seeded_emails e
JOIN mailings m ON coalesce(m.airtable_field, m.title) = e.mailing;

-- Mailings written on the site: Jo's draft to the Commons, with a merge
-- field, a part only for those who signed the Frontier AI letter, and a
-- file; one scheduled for three days' time; one sent last week, one letter
-- of it bounced and one replied to.
CREATE TEMP TABLE seed_letter ON COMMIT DROP AS SELECT
  '{"type": "doc", "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Dear "}, {"type": "field", "attrs": {"field": "salutation"}}, {"type": "text", "text": ","}]}, {"type": "onlyFor", "attrs": {"condition": "frontier-ai-letter:signed"}, "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Thank you for signing the letter."}]}]}, {"type": "paragraph", "content": [{"type": "text", "text": "Will you come and meet us?"}]}]}'::jsonb AS body;
INSERT INTO mailings (title, subject, audience, channel, provider, filter, body, created_by, sent_from, from_name, due_at, state, ask, created_at, opened_at)
SELECT m.title, m.title, 'politicians', 'email', 'gmail', m.filter::jsonb, b.body, 'jo@pauseai.uk', m.sent_from, m.from_name, now() + m.due, m.state,
  'edinburgh-conference-2026', least(now(), now() + m.due) - interval '2 days', now() - interval '1 hour'
FROM seed_letter b, (VALUES
  ('Meet us in Westminster', '{"list": "politicians", "params": {"house": "commons"}}', NULL, NULL, NULL::interval, 'draft'),
  ('Edinburgh reminder', '{"list": "politicians", "params": {"nation": "scotland"}}', 'jo@pauseai.uk', 'Jo Seed', interval '3 days', 'scheduled'),
  ('Edinburgh follow-up', '{"list": "politicians", "params": {}}', 'jo@pauseai.uk', 'Jo Seed', interval '-7 days', 'sent')
) m (title, filter, sent_from, from_name, due, state);
INSERT INTO mailing_attachments (mailing_id, filename, content_type, content)
-- A one-page PDF, the smallest a reader draws: "Briefing" on an A4 page.
SELECT id, 'briefing.pdf', 'application/pdf', convert_to($pdf$%PDF-1.4
1 0 obj <</Type /Catalog /Pages 2 0 R>> endobj
2 0 obj <</Type /Pages /Kids [3 0 R] /Count 1>> endobj
3 0 obj <</Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources <</Font <</F1 5 0 R>>>>>> endobj
4 0 obj <</Length 39>> stream
BT /F1 48 Tf 72 720 Td (Briefing) Tj ET
endstream endobj
5 0 obj <</Type /Font /Subtype /Type1 /BaseFont /Helvetica>> endobj
trailer <</Root 1 0 R>>
%%EOF
$pdf$, 'UTF8') FROM mailings WHERE title = 'Meet us in Westminster';
CREATE TEMP TABLE seed_written ON COMMIT DROP AS
SELECT nextval(pg_get_serial_sequence('letters', 'id')) AS id, m.id AS mailing_id, m.state, m.due_at, m.created_at, n.id AS person,
  -- By name: Morag first, then Dora, then Polly.
  n.salutation, n.name, row_number() OVER (PARTITION BY m.id ORDER BY n.name) AS n
FROM mailings m JOIN notable_people n ON n.airtable_id IN ('recDummy', 'recPlaceholder', 'recMorag')
WHERE m.title IN ('Edinburgh reminder', 'Edinburgh follow-up');
INSERT INTO letters (id, kind, notable_person_id, status, created_at, sent_at, replied_at) OVERRIDING SYSTEM VALUE
SELECT w.id, 'pauseai', w.person,
  CASE WHEN w.state = 'scheduled' THEN 'scheduled' WHEN w.n = 1 THEN 'bounced' ELSE 'sent' END,
  w.created_at, CASE WHEN w.state = 'sent' THEN w.due_at END,
  CASE WHEN w.state = 'sent' AND w.n = 3 THEN w.due_at + interval '1 day' END
FROM seed_written w;
INSERT INTO letters_from_pauseai (id, mailing_id, merge_values)
SELECT w.id, w.mailing_id, json_build_object('values', json_build_object('salutation', w.salutation, 'name', w.name), 'meets', '[]'::json)
FROM seed_written w;
-- The follow-up went from Jo's Gmail: each letter's send, with its
-- Message-ID and thread; Morag's bounced, as Jo's mailbox showed, and Polly
-- answered hers, the reply kept whole (lib/server/fixtures/letter-replies/).
WITH v AS (SELECT nextval(pg_get_serial_sequence('sends', 'id')) AS id, * FROM (
  SELECT w.due_at, 'mailing', w.id, lower(n.email), 'sent', 'gmail-seed-' || w.n, 'gmail', 'jo@pauseai.uk',
    'fixture-letter-' || w.n || '@pauseai.uk', 'thread-seed-' || w.n
  FROM seed_written w JOIN notable_people n ON n.id = w.person WHERE w.state = 'sent'
) AS v0 (at, purpose, letter_id, address, outcome, message_id, provider, sender, rfc_message_id, gmail_thread_id)),
sent AS (INSERT INTO sends (id, at, purpose, letter_id, address, outcome, message_id, provider, went_as) OVERRIDING SYSTEM VALUE
  SELECT id, at, purpose, letter_id::bigint, address, outcome, message_id, provider, 'email' FROM v)
INSERT INTO email_sends (send_id, provider, sender, rfc_message_id, gmail_thread_id)
SELECT id, provider, sender, rfc_message_id, gmail_thread_id FROM v;
SELECT setval(pg_get_serial_sequence('email_problems', 'id'), (SELECT max(id) FROM email_problems));
INSERT INTO email_problems (at, address, message_id, kind, reason, can_reset, gmail_message_id)
SELECT w.due_at + interval '5 minutes', lower(n.email), 'gmail-seed-1', 'soft',
  '452 4.2.2 The recipient''s inbox is out of storage space.', true, 'gmail-seed-bounce'
FROM seed_written w JOIN notable_people n ON n.id = w.person WHERE w.state = 'sent' AND w.n = 1;
INSERT INTO letter_replies (letter_id, account, gmail_message_id, gmail_thread_id, rfc_message_id, from_address, from_name,
  subject, at, from_us, blob_key, size)
SELECT w.id, 'jo@pauseai.uk', 'gmail-seed-reply', 'thread-seed-3', 'fixture-polly-thanks@example.org', lower(n.email), n.name,
  'Re: Edinburgh follow-up', w.due_at + interval '1 day', false, 'fixture/polly-thanks.eml.gz', 512
FROM seed_written w JOIN notable_people n ON n.id = w.person WHERE w.state = 'sent' AND w.n = 3;
-- What happened to each, as sending and reading Jo's Gmail record it: in
-- the mailing sent, sent, and the bounce and the reply.
INSERT INTO letter_events (letter_id, at, status, details)
SELECT id, due_at, 'sent', jsonb_build_object('from', 'jo@pauseai.uk', 'to', (SELECT lower(email) FROM letters l JOIN notable_people p ON p.id = l.notable_person_id WHERE l.id = seed_written.id), 'messageId', 'fixture-letter-' || n || '@pauseai.uk',
  'threadId', 'thread-seed-' || n)
FROM seed_written WHERE state = 'sent';
INSERT INTO letter_events (letter_id, at, status, details)
SELECT w.id, w.due_at + interval '5 minutes', 'bounced', jsonb_build_object('status', '4.2.2', 'account', 'jo@pauseai.uk',
  'reason', '452 4.2.2 The recipient''s inbox is out of storage space.', 'email', lower(n.email))
FROM seed_written w JOIN notable_people n ON n.id = w.person WHERE w.state = 'sent' AND w.n = 1;
INSERT INTO letter_events (letter_id, at, status, details)
SELECT w.id, w.due_at + interval '1 day', 'replied', jsonb_build_object('from', lower(n.email), 'name', n.name,
  'gmailMessageId', 'gmail-seed-reply')
FROM seed_written w JOIN notable_people n ON n.id = w.person WHERE w.state = 'sent' AND w.n = 3;

-- A mailing stopped part-way, with no ask, with every way a letter can
-- fail: one sent; three skipped, as he'd left office, he had no address,
-- and his address was blocked; one Gmail refused; and one never sent, as
-- the mailing was stopped first.
INSERT INTO mailings (title, subject, audience, channel, provider, filter, body, created_by, sent_from, from_name, due_at, state, created_at)
SELECT 'Briefing on the bill', 'Briefing on the bill', 'politicians', 'email', 'gmail', '{"list": "politicians", "params": {}}', b.body,
  'jo@pauseai.uk', 'jo@pauseai.uk', 'Jo Seed', now() - interval '4 days', 'cancelled', now() - interval '6 days'
FROM seed_letter b;
CREATE TEMP TABLE seed_stopped ON COMMIT DROP AS
SELECT nextval(pg_get_serial_sequence('letters', 'id')) AS id, n.id AS person, n.salutation, n.name, s.status, s.reason
FROM (VALUES
  ('recMo', 'sent', NULL),
  ('recGone', 'skipped', 'left-office'),
  ('recSeedWilliam', 'skipped', 'no-email'),
  ('recSeedDafydd', 'skipped', 'blocked'),
  ('recSeedSian', 'not_sent', NULL),
  ('recSeedBaroness', 'cancelled', NULL)
) s (airtable_id, status, reason) JOIN notable_people n USING (airtable_id);
INSERT INTO letters (id, kind, notable_person_id, status, created_at, sent_at) OVERRIDING SYSTEM VALUE
SELECT id, 'pauseai', person, status, now() - interval '6 days', CASE WHEN status = 'sent' THEN now() - interval '4 days' END
FROM seed_stopped;
INSERT INTO letters_from_pauseai (id, mailing_id, merge_values, skip_reason)
SELECT s.id, m.id, json_build_object('values', json_build_object('salutation', s.salutation, 'name', s.name), 'meets', '[]'::json), s.reason
FROM seed_stopped s JOIN mailings m ON m.title = 'Briefing on the bill';
INSERT INTO letter_events (letter_id, at, status, details)
SELECT id, now() - interval '4 days', CASE status WHEN 'not_sent' THEN 'failed' ELSE status END,
  CASE WHEN reason IS NULL THEN '{}' ELSE jsonb_build_object('reason', reason) END
FROM seed_stopped WHERE status <> 'cancelled';

-- A broadcast to supporters, by email, to those following the calendar,
-- sent last week. Its copies are with the other broadcasts', at the end.
INSERT INTO mailings (title, subject, audience, channel, provider, topic, filter, body, created_by, sent_from, from_name, due_at, state, created_at)
SELECT 'Events this month', 'Events this month', 'supporters', 'email', 'gmail', 'events',
  '{"list": "supporters", "params": {"contact": "email:events:yes"}}',
  '{"type": "doc", "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Hi "}, {"type": "field", "attrs": {"field": "firstName"}}, {"type": "text", "text": ","}]}, {"type": "paragraph", "content": [{"type": "text", "text": "Here''s what''s on this month: a talk in Leeds on the 12th, and flyering in London on the 20th. Come along to either."}]}, {"type": "paragraph", "content": [{"type": "text", "text": "PauseAI UK"}]}]}',
  'jo@pauseai.uk', 'hello@pauseai.uk', 'PauseAI UK', now() - interval '6 days 2 hours', 'sent', now() - interval '8 days 2 hours';

-- ---------------------------------------------------------- import log

-- Every job, in every state: Luma runs hourly, stopping short in each way;
-- Parliament's import unchanged, one applied by Jo, one held and replaced by
-- the next night's, and held now, as it would mark every MP without an ID as
-- having left; ControlAI reads, one failed; and the
-- signatory import, once.
INSERT INTO import_runs (at, job, started_by, status, failure, result, decided_by) VALUES
  (now() - interval '3 days', 'import-luma', 'nightly', 'ok', NULL, '{"events": 12, "eventsSynced": 8, "eventsLeft": 4, "guestsChanged": 40, "people": 18, "contacts": 9, "supportersAdded": 15, "linked": 20, "requests": 150, "stoppedBy": "rate-limit"}', NULL),
  (now() - interval '2 days', 'import-luma', 'nightly', 'ok', NULL, '{"events": 0, "eventsSynced": 4, "eventsLeft": 0, "guestsChanged": 6, "people": 2, "contacts": 1, "supportersAdded": 2, "linked": 2, "requests": 60, "stoppedBy": "time"}', NULL),
  (now() - interval '2 days' + interval '1 minute', 'import-luma', 'jo@pauseai.uk', 'unchanged', NULL, '{"events": 0, "eventsSynced": 0, "eventsLeft": 0, "guestsChanged": 0, "people": 0, "contacts": 0, "supportersAdded": 0, "linked": 0, "requests": 0, "stoppedBy": "running"}', NULL),
  (now() - interval '1 day', 'import-luma', 'nightly', 'failed', '{"said": "Luma answered 500", "service": "luma", "kind": "refused", "status": 500}', '{}', NULL),
  (now() - interval '1 hour', 'import-luma', 'nightly', 'ok', NULL, '{"events": 1, "eventsSynced": 1, "eventsLeft": 0, "guestsChanged": 2, "people": 1, "contacts": 0, "supportersAdded": 1, "linked": 1, "requests": 5}', NULL),
  (now() - interval '2 days' + interval '1 hour', 'import-parliament', 'nightly', 'unchanged', NULL, '{"changes": {"added": [], "changed": [], "left": [], "renamed": [], "unofficial": [], "salutations": []}, "vacant": [], "relinked": {"read": 0, "unread": 0, "linked": 0, "unlinked": 0, "offices": 0}}', NULL),
  (now() - interval '6 days', 'import-parliament', 'nightly', 'applied', NULL, '{"changes": {"added": [], "changed": [], "left": [{"id": 0, "name": "Rob Removed", "house": "commons", "constituency": "Removed Seat", "status": "left_office", "date": null, "reason": null}], "renamed": [], "unofficial": [], "salutations": []}, "members": [], "endings": []}', 'jo@pauseai.uk'),
  (now() - interval '1 day' + interval '6 minutes', 'import-parliament', 'nightly', 'discarded', NULL, '{"changes": {"added": [], "changed": [], "left": [{"id": 0, "name": "Rob Removed", "house": "commons", "constituency": "Removed Seat", "status": "left_office", "date": null, "reason": null}], "renamed": [], "unofficial": [], "salutations": []}, "members": [], "endings": []}', 'newer run'),
  (now() - interval '1 hour' + interval '6 minutes', 'import-parliament', 'nightly', 'held', NULL, '{"changes": {"added": [{"officialId": 99901, "house": "commons", "name": "Nina New", "constituency": "New Seat", "party": "Green", "country": "england", "emails": ["nina.new.mp@parliament.uk"], "websites": [], "salutation": "Ms New"}], "changed": [], "left": [], "renamed": [], "unofficial": [], "salutations": []}, "members": [{"officialId": 99901, "house": "commons", "name": "Nina New", "constituency": "New Seat", "party": "Green", "country": "england", "emails": ["nina.new.mp@parliament.uk"], "websites": [], "salutation": "Ms New"}], "endings": []}', NULL),
  (now() - interval '2 days' + interval '2 hours', 'import-controlai', 'nightly', 'ok', NULL, '{"pdfUrl": "https://images.controlai.com/letter.pdf", "signatories": 86, "matched": 74, "added": 1, "removed": 0, "problems": [{"name": "Baroness Nobody", "kind": "nobody", "candidates": []}]}', NULL),
  (now() - interval '1 day' + interval '2 hours', 'import-controlai', 'nightly', 'failed', '{"said": "No PDF linked from the letter page"}', '{}', NULL),
  -- CiviCRM's first pull, Kit's unsubscribe and Gil leaving the chapter the next day, then nothing new.
  (now() - interval '2 days', 'import-civicrm', 'nightly', 'ok', NULL, '{"contacts": 11, "added": 11, "changed": 0, "gone": 0, "optOuts": 0, "blocked": 1}', NULL),
  (now() - interval '1 day', 'import-civicrm', 'nightly', 'ok', NULL, '{"contacts": 10, "added": 0, "changed": 1, "gone": 1, "optOuts": 1, "blocked": 0}', NULL),
  (now() - interval '1 hour' + interval '30 minutes', 'import-civicrm', 'nightly', 'unchanged', NULL, '{"contacts": 10, "added": 0, "changed": 0, "gone": 0, "optOuts": 0, "blocked": 0}', NULL),
  (now() - interval '2 hours' + interval '20 minutes', 'read-gmail', 'nightly', 'ok', NULL, '{"accounts": [{"account": "mailings@pauseai.uk", "replies": 1, "autoReplies": 2, "bounces": 0}]}', NULL),
  (now() - interval '1 hour' + interval '20 minutes', 'read-gmail', 'nightly', 'unchanged', NULL, '{"accounts": [{"account": "mailings@pauseai.uk", "replies": 0, "autoReplies": 0, "bounces": 0}]}', NULL),
  -- The newest read found mail in the letters inbox it couldn't handle, which the dashboard shows.
  (now() - interval '30 minutes', 'read-gmail', 'nightly', 'ok', NULL, '{"accounts": [{"account": "mailings@pauseai.uk", "replies": 0, "autoReplies": 0, "bounces": 0}, {"account": "fixture-letters@pauseai.uk", "replies": 1, "autoReplies": 0, "bounces": 0, "relayed": 1, "spam": 1, "uncertain": 0, "notUnderstood": [{"gmailMessageId": "18c0ffee00000001", "from": "stranger@example.com", "subject": "Hello", "reason": "stranger"}]}]}', NULL);

-- The held import would mark every MP here who has no ID from Parliament as
-- having left, as its list has only Nina New: so it's held.
UPDATE import_runs SET result = jsonb_set(result, '{changes,left}', (
  SELECT jsonb_agg(jsonb_build_object('id', n.id, 'name', n.name, 'house', p.house, 'constituency', p.constituency,
    'status', 'left_office', 'date', NULL, 'reason', NULL) ORDER BY n.id)
  FROM notable_people n JOIN politicians p USING (id)
  WHERE p.house IN ('commons', 'lords') AND n.status = 'in_office' AND NOT p.is_test))
WHERE job = 'import-parliament' AND status = 'held';

-- ------------------------------------------------------------ audit log

-- Who did what, as the staff pages and the jobs log it: every kind of entry.
INSERT INTO audit_log (at, actor, action, details) VALUES
  (now() - interval '60 days', 'sync', 'add politician', '{"id": 0, "airtableId": "recDummy", "house": "commons", "name": "Ms Dora Dummy", "salutation": "Ms Dummy", "constituency": "Hackney North and Stoke Newington", "party": "Labour", "email": "mp90001.office@parliament.uk"}'),
  (now() - interval '60 days', 'sync', 'add politician', '{"id": 0, "airtableId": "recPlaceholder", "house": "commons", "name": "Polly Placeholder", "salutation": "Ms Placeholder", "constituency": "Cities of London and Westminster", "party": "Labour (Co-op)", "email": "polly.placeholder.mp@parliament.uk"}'),
  (now() - interval '60 days', 'sync', 'add politician', '{"id": 0, "airtableId": "recGone", "house": "commons", "name": "Gordon Gone", "salutation": "Mr Gone", "constituency": "Former Seat", "party": "Independent", "email": "gordon.gone.mp@parliament.uk"}'),
  (now() - interval '60 days', 'sync', 'apply MP sync', '{"added": 3, "removed": 0, "changed": 0}'),
  (now() - interval '100 days', 'admin@pauseai.uk', 'add staff account', '{"email": "jo@pauseai.uk", "to": ["supporters"]}'),
  (now() - interval '100 days', 'admin@pauseai.uk', 'add staff account', '{"email": "samuel.whitlock@pauseai.uk", "to": []}'),
  (now() - interval '40 days', 'admin@pauseai.uk', 'add staff account', '{"email": "gone@pauseai.uk", "to": []}'),
  (now() - interval '30 days', 'admin@pauseai.uk', 'add politician', '{"id": 0, "house": "lords", "name": "Lord Seedling of Example", "constituency": null, "party": "Crossbench", "email": null}'),
  (now() - interval '30 days', 'admin@pauseai.uk', 'import signatories from Airtable', '{"matched": 2, "added": 1, "alreadySet": 0}'),
  (now() - interval '25 days', 'admin@pauseai.uk', 'remove staff account', '{"email": "gone@pauseai.uk", "permissions": []}'),
  (now() - interval '20 days', 'sync', 'apply MP sync', '{"added": 0, "removed": 1, "changed": 0}'),
  (now() - interval '19 days', 'jo@pauseai.uk', 'discard held MP sync', '{"id": 7}'),
  (now() - interval '18 days', 'sync', 'remove politician', '{"id": 0, "name": "Gordon Gone"}'),
  (now() - interval '18 days', 'admin@pauseai.uk', 'apply held MP sync', '{"id": 8}'),
  (now() - interval '10 days', 'controlai', 'import ControlAI letter', '{"added": 1, "removed": 0, "problems": 1}'),
  (now() - interval '10 days', 'controlai', 'set status', '{"politicianId": 0, "ask": "controlai-letter", "status": "signed", "date": "2026-09-11", "note": ""}'),
  (now() - interval '9 days', 'sync', 'edit politician', '{"id": 0, "airtableId": "recPlaceholder", "house": "commons", "name": "Polly Placeholder", "salutation": "Ms Placeholder", "constituency": "Cities of London and Westminster", "party": "Labour (Co-op)", "email": "polly.placeholder.mp@parliament.uk"}'),
  (now() - interval '15 days', 'jo@pauseai.uk', 'erase supporter', '{"id": 99, "reference": "GDPR-2026-014", "letters": 1, "lumaUsers": 1, "members": 1}'),
  (now() - interval '12 days', 'samuel.whitlock@pauseai.uk', 'edit politician', '{"id": 0, "house": "lords", "name": "Lord Seedling of Example", "salutation": "Lord Seedling", "constituency": null, "party": "Crossbench", "email": null}'),
  (now() - interval '12 days' + interval '1 minute', 'postmark', 'block address', '{"address": "no-such-mailbox@pauseai.uk", "kind": "hard"}'),
  (now() - interval '9 days', 'postmark', 'block address', '{"address": "gordon.gone.mp@parliament.uk", "kind": "hard"}'),
  (now() - interval '6 days', 'admin@pauseai.uk', 'add staff account', '{"email": "policy@pauseai.uk", "to": []}'),
  (now() - interval '5 days' + interval '3 hours', 'postmark', 'block address', '{"address": "rob.removed.mp@parliament.uk", "kind": "complaint"}'),
  (now() - interval '4 days', 'admin@pauseai.uk', 'set staff permissions', '{"email": "samuel.whitlock@pauseai.uk", "from": [], "to": []}'),
  (now() - interval '3 days', 'jo@pauseai.uk', 'view supporter', '{"id": 1}'),
  (now() - interval '3 days', 'jo@pauseai.uk', 'set status', '{"politicianId": 0, "ask": "controlai-letter", "status": "signed", "date": null, "note": ""}'),
  (now() - interval '2 days', 'samuel.whitlock@pauseai.uk', 'set status', '{"politicianId": 0, "ask": "frontier-ai-letter", "status": "signed", "date": null, "note": ""}'),
  (now() - interval '4 days', 'postmark', 'block address', '{"address": "polly.placeholder.mp@parliament.uk", "kind": "hard"}'),
  (now() - interval '2 days' + interval '1 hour', 'jo@pauseai.uk', 'unblock address', '{"address": "polly.placeholder.mp@parliament.uk", "note": "Mailbox working again, their office says"}'),
  (now() - interval '1 day', 'jo@pauseai.uk', 'set status', '{"politicianId": 0, "ask": "frontier-ai-letter", "status": "signed", "date": null, "note": "Confirmed by their office"}'),
  (now() - interval '1 day' + interval '2 hours', 'nightly', 'import ControlAI letter', '{"error": "No PDF linked from the letter page"}'),
  (now() - interval '2 hours', 'jo@pauseai.uk', 'view supporter', '{"id": 4}'),
  (now() - interval '6 days', 'sync', 'apply politician sync', '{"added": 0, "removed": 1, "changed": 0}'),
  (now() - interval '6 days', 'sync', 'remove politician', '{"id": 0, "name": "Rob Removed"}'),
  (now() - interval '1 hour' + interval '5 minutes', 'sync', 'hold politician sync', '{"added": 1, "removed": 22, "changed": 1}'),
  (now() - interval '20 days', 'airtable', 'set status', '{"politicianId": 0, "ask": "edinburgh-conference-2026", "status": "declined", "date": null, "note": ""}'),
  (now() - interval '20 days', 'airtable', 'set status', '{"politicianId": 0, "ask": "controlai-statement", "status": "signed", "date": "2025-02-06", "note": ""}'),
  (now() - interval '5 days', 'admin@pauseai.uk', 'import web form letters', '{"imported": 3, "skipped": 3, "alreadyHere": 1, "noPolitician": 1}'),
  (now() - interval '1 day' + interval '1 hour' + interval '1 minute', 'sync', 'copy PauseAI emails', '{"added": 4}');
-- The entries about a politician name their row.
UPDATE audit_log a SET details = jsonb_set(a.details, '{id}', to_jsonb(p.id)) FROM notable_people p
  WHERE a.action IN ('add politician', 'edit politician', 'remove politician') AND p.name = a.details->>'name';
UPDATE audit_log SET details = jsonb_set(details, '{politicianId}', to_jsonb((SELECT id FROM notable_people WHERE name = 'Lord Seedling of Example'))) WHERE action = 'set status' AND actor = 'controlai';
UPDATE audit_log SET details = jsonb_set(details, '{politicianId}', to_jsonb((SELECT id FROM politicians WHERE test_postcode = 'ZZ99ZZ'))) WHERE action = 'set status' AND details->>'ask' = 'controlai-letter' AND actor = 'jo@pauseai.uk';
UPDATE audit_log SET details = jsonb_set(details, '{politicianId}', to_jsonb((SELECT id FROM notable_people WHERE airtable_id = 'recDummy'))) WHERE action = 'set status' AND details->>'note' = '' AND actor = 'samuel.whitlock@pauseai.uk';
UPDATE audit_log SET details = jsonb_set(details, '{politicianId}', to_jsonb((SELECT id FROM politicians WHERE test_postcode = 'ZZ99ZH'))) WHERE action = 'set status' AND details->>'note' = 'Confirmed by their office';
UPDATE audit_log SET details = jsonb_set(details, '{politicianId}', to_jsonb((SELECT id FROM notable_people WHERE airtable_id = 'recPlaceholder'))) WHERE action = 'set status' AND actor = 'airtable';

-- -------------------------------------------------------- March to Freeze AI

-- The second organisation (lib/organisations.ts), whose rows name it, as
-- every row above is PauseAI UK's. The admin opens every part it has, and
-- Jo its supporters. Its own supporters signed up on the march's form, each
-- with a ZIP code its list of them has, so each is placed in a state: Dana
-- and Luis, Priya with a number she ticked to get texts at, and Jane
-- Fixture, by the same address as PauseAI UK's Jane, who is another
-- supporter there.
INSERT INTO staff_permissions (email, permissions, org_id)
SELECT a.email, t.permissions, 2
FROM (VALUES ('admin@pauseai.uk', '{supporters,outreach,admin}'::text[]), ('jo@pauseai.uk', '{supporters}')) AS t(email, permissions)
JOIN staff_accounts a USING (email)
ON CONFLICT (email, org_id) DO UPDATE SET permissions = excluded.permissions;

-- Its Luma webhook's secret, pasted into its Keys page, encrypted with the
-- fixtures' ORG_KEYS_KEY (lib/server/fixtures/fixture-env.mjs), so its page
-- has one key pasted and one still to set.
INSERT INTO organisation_keys (org_id, service, secret, set_by, set_at) VALUES
  (2, 'luma-webhook', '\x070707070707070707070707e73aa564103681c94356bc70204427ff536b273751bf6ff5b4e697c4ca62f8f4ba5bcebdd86583108669caa05a',
   'admin@pauseai.uk', now() - interval '2 days');

-- Its audit log: what its admin did there, the key above among it. None of
-- the entries above is its own.
INSERT INTO audit_log (at, actor, action, details, org_id) VALUES
  (now() - interval '30 days', 'admin@pauseai.uk', 'add staff account', '{"email": "jo@pauseai.uk", "to": ["supporters"]}', 2),
  (now() - interval '9 days', 'admin@pauseai.uk', 'end staff sessions', '{"email": "jo@pauseai.uk", "sessions": 1}', 2),
  (now() - interval '2 days', 'admin@pauseai.uk', 'set organisation key', '{"service": "luma-webhook"}', 2);

-- Its events, on its own calendar, which has no tags, each at a time of
-- day in its own zone: the march in San Francisco at noon, Pacific time, as
-- its staff pages are, and a teach-in in New York at 7 PM, Eastern time,
-- whose times say so.
INSERT INTO luma_events (id, name, url, start_at, access, location, latitude, longitude, first_seen_at, changed_at,
  guests_synced_at, location_type, time_zone, org_id) VALUES
  ('evt-bIbpR6iCtyjwORE', 'March to Freeze AI', 'march-to-freeze-ai',
   (date_trunc('day', now() AT TIME ZONE 'America/Los_Angeles') + interval '60 days 12 hours') AT TIME ZONE 'America/Los_Angeles',
   'manage', '{"city": "San Francisco", "address": "Civic Center Plaza, San Francisco", "region": "California", "country": "United States"}',
   37.7793, -122.4193, now() - interval '30 days', now() - interval '1 day', now() - interval '1 hour', 'offline',
   'America/Los_Angeles', 2),
  ('evt-fixture-treaty-teach-in', 'Treaty teach-in', 'fixture-treaty-teach-in',
   (date_trunc('day', now() AT TIME ZONE 'America/New_York') + interval '40 days 19 hours') AT TIME ZONE 'America/New_York',
   'manage', '{"city": "New York", "address": "Washington Square, New York", "region": "New York", "country": "United States"}',
   40.7308, -73.9973, now() - interval '30 days', now() - interval '1 day', now() - interval '1 hour', 'offline',
   'America/New_York', 2);

-- Its list of ZIP codes, as its import loads the fixture's file of them
-- (lib/server/fixtures/fakes/geonames.ts).
INSERT INTO postcode_places (postcode, place, region, latitude, longitude, org_id) VALUES
  ('94102', 'San Francisco', 'CA', 37.7813, -122.4167, 2),
  ('94103', 'San Francisco', 'CA', 37.7725, -122.4147, 2),
  ('94110', 'San Francisco', 'CA', 37.7509, -122.4153, 2),
  ('94612', 'Oakland', 'CA', 37.8085, -122.2696, 2),
  ('95816', 'Sacramento', 'CA', 38.5728, -121.4675, 2),
  ('97204', 'Portland', 'OR', 45.5181, -122.6745, 2),
  ('10001', 'New York', 'NY', 40.7484, -73.9967, 2);

-- Its supporters' sign-ups on the march's form, each sent to the march's
-- event on Luma.
WITH entries AS (
  INSERT INTO form_entries (form, created_at, name, email, phone, postcode, contact_consent, org_id)
  SELECT 'march-freeze', now() - e.ago, e.name, e.email, e.phone, e.zip, e.texts, 2
  FROM (VALUES
    ('Dana Treaty', 'dana.treaty@example.com', NULL, '94103', false, interval '20 days'),
    ('Luis Treaty', 'luis.treaty@example.com', NULL, '94612', false, interval '12 days'),
    ('Priya Treaty', 'priya.treaty@example.com', '+14155550100', '95816', true, interval '6 days'),
    ('Jane Fixture', 'jane.fixture@example.com', NULL, '97204', false, interval '2 days')
  ) AS e(name, email, phone, zip, texts, ago)
  RETURNING id
)
INSERT INTO form_entry_luma (entry_id, event_id, status, org_id)
SELECT id, 'evt-bIbpR6iCtyjwORE', 'added', 2 FROM entries;

-- One from outside the US and the UK, who asked on the march's form to be
-- told of a march near her and picked her city, with where that city is,
-- which places her.
INSERT INTO city_places (geonames_id, name, country, latitude, longitude, org_id) VALUES
  (2950159, 'Berlin', 'DE', 52.52437, 13.41053, 2);
INSERT INTO form_entries (form, created_at, name, email, city, geonames_id, contact_consent, org_id) VALUES
  ('march-interest-city', now() - interval '3 days', 'Lena Treaty', 'lena.treaty@example.com', 'Berlin', 2950159, false, 2);
