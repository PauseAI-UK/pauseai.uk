# A march in many cities

The March to Freeze AI is on 13 March 2027, from noon to 3 PM local time, in San Francisco, New York and London. About ten cities are expected by 8 January 2027, five of them in the US. This plan is for adding a city by making its event on Luma, with no developer, and for a page that looks good with that many.

## What changes

| | Today | New |
| --- | --- | --- |
| Adding a city | A developer adds it to the code | Staff make its Luma event, and it's on the site within about ten minutes |
| Choosing a city | A row of buttons in the hero, and another on the form | Cities listed by continent, as part of the hero's design |
| A link to one city | None | `marchtofreeze.ai/#berlin` opens the page with Berlin chosen |
| The film | Partway down the page | In the hero |
| The date and time in the hero | San Francisco's, with no time zone | The chosen city's |
| Someone outside the US and UK | Can only ask to be told of a march nearby | Can sign up for their city's march, with a name and an email |
| Telling people near a new march | Staff find them on Supporters' People by tag and distance, and write a broadcast | The site drafts the broadcast, and staff check it and send it |

## Adding a city

Staff make the event on March to Freeze AI's own Luma calendar, set its location, and give it the tag "March" when it's ready to be seen. The Luma import runs every 5 minutes, and already copies every event with its tags, city, coordinates and time zone. The page lists each upcoming public event that has the tag.

For example, with these three events on the calendar:

| Event | Tag | Location | On the page |
| --- | --- | --- | --- |
| March to Freeze AI: Berlin | March | Berlin | Berlin, under Europe |
| March to Freeze AI: Paris | None | Paris | Not yet, as it has no tag |
| Poster making | None | Boston | No, as it isn't a march |

- **Our calendar has to run the event.** The site can't count or register people for an event that another group's calendar runs and ours only lists. The other way round is fine: a group's calendar can list our event, and its people can be hosts.
- **The city's name** is the city in the event's location. Its coordinates give the country, and so the continent.
- **A tagged event that can't be shown**, because it has no location or another calendar runs it, is reported to staff by email, with what to fix.
- **A change on Luma** to a time or place reaches the page the same way. A march that's cancelled, made private or over leaves the page.
- **London** stays on PauseAI UK's calendar, with the same tag, and any other UK city goes there too. The page lists the marches on both calendars.

## The page

- **Order:** the page's own continent is first. Within each continent, the city with the most people going is first. "My city isn't here yet" is always last, and leads to today's form for being told of a march nearby.
- **How many are going** shows for a city once it has 20, so a new one doesn't look empty. The total counts every city.
- **A city's link** ends in its name, such as `#new-york`. If two cities share a name, both have their region added. A link to a city that's gone opens the page as usual. Tags still work, as in `marchtofreeze.ai/?utm_source=in#berlin`. Every city's link has the same preview picture, as browsers don't send the site the part after `#`.
- **The hero** keeps its photos of people, its title and its date. The cities are in columns by continent, over a button that registers for the chosen one. The film takes the place of the bottom right photo, and plays there.
- **The form** stays in its blue band at the bottom of the page. "Where will you march?" is a list by continent on the left, with how many are going to each, and the chosen city's form is in the white card on the right. "What to expect" moves under the list, and the "Register for the march" heading and the sentence under it go.
- **With more than about 15 cities** the hero's columns get too long, and it needs one box that opens a list instead. A map of the marches may come later.

## Signing up

Whoever's calendar the march is on keeps the sign-up, and the form says so.

| March | Kept by | Asks |
| --- | --- | --- |
| In the US | March to Freeze AI | As now: name and email, with a phone number and ZIP code optional |
| In the UK | PauseAI UK | As London's form does now |
| Anywhere else | March to Freeze AI | Name and email |

For a march anywhere else, a line by the button says they'll get March to Freeze AI's emails and can unsubscribe, as today's form for "My city" does. The site registers them on Luma, which emails their confirmation. The page is in English everywhere.

This is a new use of personal data, so `docs/data-protection.md` and March to Freeze AI's privacy policy change with it. Erasure needs nothing new, as these sign-ups are kept with the rest.

## Telling people nearby

When a march appears, the site drafts one email broadcast to everyone within 50 miles who asked to be told of a march near them, and tells staff it's there. Staff check it and press Send. Someone near two new marches is told of each, and nobody is told of the same one twice.

Each organisation writes to its own people: PauseAI UK about a UK city, and March to Freeze AI about any other.

## What's stored

There's no new table. Events are already in `luma_events`, and which march someone signed up for is in `form_entry_luma`. One migration adds **when an event ends**, as `end_at` in `luma_events`. Luma's API gives it, but the import doesn't keep it yet.

Every city's sign-ups are the one form, `march-freeze`, whose row for each organisation says what filling it in agrees to. A new form is needed only where that differs, never for a new city, country or date.

A Berlin sign-up is then kept like this:

| Table | Row |
| --- | --- |
| `luma_events` | `evt-berlin`, tags March, city Berlin, starts 12:00, ends 15:00, Europe/Berlin |
| `form_entries` | 501, `march-freeze`, Jane Smith, jane.smith@example.com |
| `form_entry_luma` | entry 501, `evt-berlin`, added |

- **Worked out each time:** the list of cities, their continents and their links.
- **Leaves the code:** `MARCH_PLACES`, and San Francisco and New York in `MARCHES` (`lib/marches.ts`). `MARCHES` keeps what Luma can't say of PauseAI UK's marches, such as their pages, photos and records.
- **The tag is a setting of each organisation's.** The import tags events itself, and would otherwise take "March" for the name of a place and give it to any event with "march" in its title.

## The order of work

1. **One form, `march-freeze`**, in place of `march-2027-04` and `march-2027-02`. One PR adds it and signs people up under it. A second, once that's live, moves the older sign-ups to it and deletes the old names.
1. **Cities from Luma:** the list by continent, the links, and the form for other countries, in today's design. The 8 January cities need only this.
2. **The new hero and form**, with the film.
3. **The drafted broadcast.** Until then staff write it, as they do now.

## Questions

- **Q2, the tag:** what puts an event on the page, a "March" tag, or a name that starts "March to Freeze AI"? The plan says the tag. Going by the name is one step fewer, but "March to Freeze AI: poster making" would be listed as a city.
- **Q3, other countries:** is a name and an email enough from someone in Berlin, or do organisers need phone numbers too?
- **Q4, telling people nearby:** do staff press Send, or does the site send by itself? The plan says staff, as a mistake on Luma could otherwise email everyone nearby.
- **Q6, pauseai.uk:** does its London page list every city on its form, and keep its own hero? The plan says yes.

## For people to do

- Before the first march in the EU is listed, ask a lawyer whether March to Freeze AI needs a representative in the EU and the UK, and which body its privacy policy should name as responsible. Ask too whether the form is clear enough about who keeps a sign-up.
- Before the first part goes live, make the "March" tag on both Luma calendars and give it to the three marches there are.
