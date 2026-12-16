# Global's KPI report

Each quarter, PauseAI Global asks every chapter to fill in its Chapter
Metrics Submission, a Notion form that feeds its Global KPI Tracker. This
doc says how to answer it for PauseAI UK. Most of the numbers come from
the site's database, through the queries below. The rest are written or
counted by a person.

## Who answers what

| #     | The form's question                              | Answer                                                                                                                |
| ----- | ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| 1     | What chapter are you reporting for               | PauseAI UK                                                                                                            |
| 2     | Reporting period                                 | The quarter, one submission each                                                                                      |
| 3     | Decision maker meetings held                     | Counted by hand, as the site doesn't record meetings. A lobby day's answers (query 6) show which MPs said they'd come |
| 4     | Emails sent to decision makers                   | Queries 1 and 2, added together, plus any sent from personal inboxes                                                  |
| 5     | Active volunteer count                           | Query 5, `active`                                                                                                     |
| 6     | Volunteers churned                               | Query 5, `churned` or `churned_repeat` (below)                                                                        |
| 7     | Public events held                               | Query 3                                                                                                               |
| 8     | Total event attendees                            | Query 3                                                                                                               |
| 9–11  | What went well, what didn't, how Global can help | Joseph writes them                                                                                                    |
| 12    | Files & media                                    | Picked by hand from our Drive                                                                                         |
| 13    | Additional info / questions                      | Optional                                                                                                              |
| 14–15 | Partners confirmed, and their names              | Left blank for now                                                                                                    |
| 16    | Stories collected                                | Left blank for now                                                                                                    |
| 17    | Media hits                                       | Query 4                                                                                                               |
| 18    | Your name and contact info                       | Whoever submits it                                                                                                    |

## What each number means

- **Emails to decision makers** are every letter to a politician sent
  through the site in the quarter, by the day it was sent: supporters'
  Email your MP letters, our own mailings, and staff's one-off emails to
  politicians. Look at query 1's mailings for a test send, and leave it out.
- **Active volunteers** are the people who, in the 30 days up to the
  quarter's end, sent their MP a letter or were an approved guest at, or
  host of, one of our Luma events. The form counts lobbying emails and
  event attendance as meaningful actions. Someone who did several things
  counts once.
- **Churned volunteers** are the people whose last action, by the same
  measure, became more than 45 days old during the quarter. Read literally,
  that counts everyone who wrote one letter or came to one event and did
  nothing since, which can be more than the active count. `churned_repeat`
  keeps only people who'd taken more than one action, which is closer to
  what Global means by a volunteer leaving. Give the form one of them, and
  say which.
- **Public events** are the Luma events marked public, not removed, that
  started in the quarter. Many are online calls, such as TuesdayPauseday,
  all-hands and organising calls, so the query also gives the count in
  person, where Luma has a physical location for the event.
- **Attendees** are approved Luma guests at those events. They're people
  who registered, not people who came, as the site doesn't import Luma's
  check-ins. A march or conference with a big sign-up can be most of a
  quarter's total, so look at query 3's list before giving the number.
  An event whose sign-ups were taken elsewhere shows no guests.
- **Media hits** are the press coverage staff have recorded on the Press
  page, by date published. The nightly press search finds articles, but
  TV clips are there only if staff added them, and social media isn't
  covered. Photos from agencies are counted separately, so the form can
  have the count with or without them.

## The queries

They read production's database, so run them with a read-only connection
to it. Set `s` to the quarter's first day and `e` to the next quarter's
first day. Both are dates in UK time.

```bash
psql "<read-only connection string>" -v s=2026-10-01 -v e=2027-01-01 -f queries.sql
```

```sql
-- 1. Letters to politicians sent through the site, and each mailing's count.
select l.kind, count(*) from letters l
where l.org_id = 1 and l.status = 'sent'
  and l.sent_at >= (:'s'::timestamp at time zone 'Europe/London')
  and l.sent_at < (:'e'::timestamp at time zone 'Europe/London')
group by 1;

select m.title, count(*) from letters l
join letters_from_pauseai p on p.id = l.id
join mailings m on m.id = p.mailing_id
where l.org_id = 1 and l.status = 'sent'
  and l.sent_at >= (:'s'::timestamp at time zone 'Europe/London')
  and l.sent_at < (:'e'::timestamp at time zone 'Europe/London')
group by 1 order by 2 desc;

-- 2. Staff's one-off emails to politicians.
select count(distinct m.id) from one_off_messages m
join one_off_thread_people p on p.thread_id = m.thread_id
where m.org_id = 1 and m.from_us
  and m.at >= (:'s'::timestamp at time zone 'Europe/London')
  and m.at < (:'e'::timestamp at time zone 'Europe/London');

-- 3. Public events and their approved guests, in person or not, then the events biggest first.
select e.location_type = 'offline' as in_person, count(distinct e.id) as events, count(g.id) as guests
from luma_events e
left join luma_guests g on g.event_id = e.id and g.approval_status = 'approved' and g.removed_at is null
where e.org_id = 1 and e.visibility = 'public' and e.removed_at is null
  and e.start_at >= (:'s'::timestamp at time zone 'Europe/London')
  and e.start_at < (:'e'::timestamp at time zone 'Europe/London')
group by 1;

select (e.start_at at time zone 'Europe/London')::date as day, e.name, e.city,
  (select count(*) from luma_guests g
   where g.event_id = e.id and g.approval_status = 'approved' and g.removed_at is null) as guests
from luma_events e
where e.org_id = 1 and e.visibility = 'public' and e.removed_at is null
  and e.start_at >= (:'s'::timestamp at time zone 'Europe/London')
  and e.start_at < (:'e'::timestamp at time zone 'Europe/London')
order by guests desc;

-- 4. Media hits by medium.
select medium, count(*) from press_coverage
where org_id = 1 and state = 'shown' and published >= :'s'::date and published < :'e'::date
group by 1;

-- 5. Active and churned volunteers.
with acts as (
  select coalesce('s' || sl.supporter_id, 'e' || fe.email_lower) as who, l.sent_at as at
  from letters l
  join letters_from_supporters lfs on lfs.id = l.id
  join form_entries fe on fe.id = lfs.entry_id
  left join lateral (select supporter_id from supporter_links where form_entry_id = fe.id limit 1) sl on true
  where l.org_id = 1 and l.status = 'sent'
  union all
  select coalesce('s' || sl.supporter_id, 'l' || g.user_id), e.start_at
  from luma_guests g
  join luma_events e on e.id = g.event_id
  left join lateral (select supporter_id from supporter_links where luma_user_id = g.user_id limit 1) sl on true
  where e.org_id = 1 and e.removed_at is null and g.removed_at is null and g.approval_status = 'approved'
  union all
  select coalesce('s' || sl.supporter_id, 'l' || h.user_id), e.start_at
  from luma_event_hosts h
  join luma_events e on e.id = h.event_id
  left join lateral (select supporter_id from supporter_links where luma_user_id = h.user_id limit 1) sl on true
  where e.org_id = 1 and e.removed_at is null
),
q as (
  select (:'s'::timestamp at time zone 'Europe/London') as s,
         (:'e'::timestamp at time zone 'Europe/London') as e
),
people as (
  select who, count(*) as actions, max(at) as last from acts, q where at < q.e group by who
)
select
  (select count(distinct who) from acts, q where at >= q.e - interval '30 days' and at < q.e) as active,
  (select count(*) from people, q
   where last >= q.s - interval '45 days' and last < q.e - interval '45 days') as churned,
  (select count(*) from people, q
   where actions > 1 and last >= q.s - interval '45 days' and last < q.e - interval '45 days') as churned_repeat;

-- 6. MPs' answers to the quarter's event asks, such as a lobby day.
select a.title, s.status, count(*) from ask_statuses s
join asks a on a.slug = s.ask and a.org_id = s.org_id
where a.org_id = 1 and a.kind = 'event' and a.date >= :'s'::date and a.date < :'e'::date
group by 1, 2 order by 1, 2;
```
