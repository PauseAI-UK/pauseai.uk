# Where an event is, as Luma says it

The staff events pages say where an event is in a way of their own: a Place
that merges the city with the local group's Luma tag ("Bristol (West of
England)"), a Tag filter for what's left, and "Group by tag" that is really
by local group. Luma itself, which is what organisers and the public see,
says it in two plain parts: the venue and its city on an event's page ("The
Oxford Blue, Oxford"), and the tags and venue on the calendar. This plan
makes the staff pages say it Luma's way, and keeps what Luma gives us about
the location as Luma gives it, so a later change (showing the full address,
say) needs no new import.

## What staff notice

| | Today | New |
| --- | --- | --- |
| Events list | A Place column: "Bristol (West of England)", or "Online (Scotland)" | A Venue column, the venue and its city as Luma's event page says them ("The Oxford Blue, Oxford"), or Online; and a Tags column, the Luma tags as the calendar shows them ("Oxford", "Big events"). No column of its own for the city |
| An event's page | Place, as the list says it | Venue, as the list says it, and its Tags |
| Filters | Place (cities, Online), Tag (every tag), On Luma | Tag (every tag) and On Luma. No filter by city: search finds one, and the local group is a tag |
| Marks beside an event's name | Taken off Luma, Big events, Private or Member-only, Approval required | Those, and one for an event whose location shows only to those registered, its words to be written; On Luma offers it too |
| Group by | Owner, or Tag | Owner, or Tag, as it is: the tags are now the ones the page shows |
| Search | Name, hosts, owner | Also the venue and the city, so "Guildford" finds the Surrey group's film night |
| An event with no local group tag | "No tag" beside its Place | "No tag" in its Tags column, as today's warning says |

## What's stored

One table changes: `luma_events`, a row of which is one event on our Luma
calendar.

- **New: `location`**, Luma's location for the event, the JSON object its
  API gives as `geo_address_json`, kept whole and unchanged: the venue's
  name (`address`), `full_address`, `city`, `region`, `country`,
  `description`, and the Google and Apple Maps place IDs. Empty for an
  event online or with no location set.
- **`city` and `region`** become columns worked out from `location`
  (generated, `location->>'city'`), rather than copied by the import, so
  they can't disagree with it. Everything that reads them today keeps
  working.
- **New: `location_visibility`**, who Luma shows the location to, as its
  API gives it: `"public"`, or `"guests-only"` for those registered alone.
  Today 211 of the calendar's 223 events are public and 12 guests-only.
- `latitude` and `longitude` stay as they are: Luma gives them apart, as
  `coordinate`.

An example, three of today's events:

| Event | `location` (some of it) | `city` | `tags` |
| --- | --- | --- | --- |
| PauseAI Oxford End of Term Social | `{"address": "The Oxford Blue", "full_address": "The Oxford Blue, 32 Marston St, Oxford OX4 1JU, UK", "city": "Oxford", "region": "England", …}` | Oxford | {Oxford} |
| PauseAI Surrey: Short Film and Discussion | `{"address": "Quakers", "full_address": "Quakers, Ward St, Guildford GU1 4LH, UK", "city": "Guildford", …}` | Guildford | {Surrey} |
| TuesdayPauseday, UK online meetup | null | null | {Online} |

## What isn't stored

- The Venue each page shows, worked out each time: `location.address`
  and `location.city`, as "The Oxford Blue, Oxford" (the city once, where
  the venue's name is the city, as Bristol's social is), or Online for an
  event held online.
- The merged Place (`lib/events/place.ts`) goes, and with it the Place
  filter. Its sort by place becomes a sort by Venue.

## Locations shown to guests only

An organiser can set an event's location to show only to those registered,
often because it's someone's home. Luma's API still gives us the address.
The import drops it today; this plan keeps it, as the hosts and staff who
run the event know it anyway, and marks it on the staff pages, as a mark
beside the event's name that On Luma can find (`location_visibility`). Of
the calendar's 223 events, 12 show their location to guests only, nearly
all public venues. The public site reads Luma's API directly
(`getEvents`), not this table, so nothing reaches it. `docs/data-protection.md`
gets a line: an event's venue, which for a guests-only event may be a
person's home, kept for staff.

## The migration

Its number follows the other open PR's first migration, so it waits for
that to merge. It adds `location`, fills it on the next import, which reads
every event's location again, and then makes `city` and `region` generated
from it.
