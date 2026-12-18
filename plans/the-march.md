# The March to Freeze AI, in every city

The March to Freeze AI becomes one march in many cities, all on 13 March 2027, from noon to 3 PM local time. It has one page, at marchtofreeze.ai. Safe AI Alliance runs it, as a project fiscally sponsored by Ban RSI, one of Nightingale's entities.

London and San Francisco have marches already. Other cities will follow as groups ask to join (Phoenix has), and each city's march has the same name. Outside the US the marches carry PauseAI's branding.

Someone with no march near them can sign up to be told when one is set up, and for other news. The page promises them nothing more. A group that wants to organise a march reaches us as they do now, not through the site.

## What goes live, and when

There are six phases, each one pull request. Phase 1 is being built now.

| Phase | When | What visitors notice | What it waits on |
| --- | --- | --- | --- |
| 1. One form for every city | today, Friday 18 December | The March to Freeze AI's form asks "Where will you march?": San Francisco, London, or somewhere else in the US or the UK | the form's new words approved |
| 2. The site at marchtofreeze.ai | today, as soon as marchtofreeze.ai answers over HTTPS | the site is at marchtofreeze.ai, and its old addresses lead there | its certificate, and its webhooks moved |
| 3. London's march renamed and moved | tomorrow, Saturday 19 December | London's page on pauseai.uk is the March to Freeze AI, on 13 March | London's Luma event changed the same day |
| 4. Sign-ups from any country | today | "somewhere else" takes any country, with a city picked from a list | Safe AI Alliance US's privacy policy |
| 5. Finding people near a city anywhere | later | nothing | |
| 6. New marches from the Luma calendar | later | a march added to the Luma calendar appears on the form, and people near it are emailed | |

The video arrives on Monday 21 December, and goes at the top of the page when it does.

## The form

It starts on San Francisco. What it asks depends on the choice:

| The choice | What it asks | Whose sign-up it is | What the form says | From phase |
| --- | --- | --- | --- | --- |
| San Francisco | what San Francisco's form asks today | Safe AI Alliance US's, for San Francisco's march | names Safe AI Alliance US | 1 |
| London | what London's page asks, with PauseAI UK's tick | PauseAI UK's, for London's march, as if made on pauseai.uk | names PauseAI UK, and links to its privacy policy | 1 |
| Somewhere else, in the US | the same as San Francisco | Safe AI Alliance US's, for no march | as San Francisco | 1 |
| Somewhere else, in the UK | name, email, city, postcode, PauseAI UK's tick | PauseAI UK's, for no march | as London | 1 |
| Somewhere else, in any other country | name, email, their city, picked from a list as they type, and a tick for email | Safe AI Alliance US's | names Safe AI Alliance US, and links to its privacy policy | 4 |

"Somewhere else" asks the country first, set to the US. It's typed to search or picked from the list. Until phase 4 the list has the US and the UK, and says other countries are coming soon.

Whoever's sign-up it is, the person becomes one of that organisation's supporters, as with any form. Someone in Phoenix is on Safe AI Alliance US's Supporters' People and gets its broadcasts, and someone in Manchester is on PauseAI UK's.

## Phase 1: one form for every city

Nobody has to do anything outside the code, except approve the words.

- **A form of the March to Freeze AI's own.** Today both sites draw one shared form. The March to Freeze AI's is to be redesigned soon, and that mustn't change London's page, so it gets its own, and pauseai.uk keeps today's. What happens once a form is sent stays shared: the spam check, keeping the sign-up, registering on Luma and the count.
- **Whose each sign-up is**, as the table above says. The site can already keep a form's sign-ups as another organisation's. "Somewhere else" is a new form, `march-interest`.
- **London's choice** signs people up for London's march as it is until phase 3: the March Against AI Extinction, on 10 April.
- **No change to the database.**

## Phase 2: the site at marchtofreeze.ai

marchtofreeze.ai and www.marchtofreeze.ai are on Netlify, in the spam check's list of addresses in Cloudflare, and in Google's login. The phase waits until they answer over HTTPS with their own certificate.

- **People:** move Luma's and Postmark's webhooks for Safe AI Alliance US to the new address.
- **Code:** marchtofreeze.ai is Safe AI Alliance US's main address, and its others redirect to it.

## Phase 3: London's march renamed and moved

- **People:** change London's Luma event to 13 March and the March to Freeze AI. If that's a little after the site changes, Luma's own emails say the old name and date meanwhile, which is accepted.
- **Code:** London's entry in `MARCHES` gets the new name, date and time. Its page on pauseai.uk moves to an address with the new name, still orange and with its own form, and the old address and `/march` lead there. Its sign-ups so far stay its sign-ups.

## Phase 4: sign-ups from any country

- **People:** write Safe AI Alliance US's privacy policy, which GDPR needs before anyone outside the US signs up. It and the tick say that someone's details may be passed to the group organising a march near them.
- **Code:** "somewhere else" takes any country, and for one that isn't the US or the UK, the city picker and a tick for email. A privacy policy page, marchtofreeze.ai/privacy. `docs/data-protection.md` says Safe AI Alliance US now keeps sign-ups from outside the US, with their city. Near, on Supporters' People, offers 100 miles as well as 5, 10, 25 and 50, for both organisations.

**The list of cities** is GeoNames' `cities15000` (https://download.geonames.org/export/dump/): the 34,296 cities of more than 15,000 people, and every capital. It's free to use with credit (CC BY 4.0), which the form gives. Each city has an id, its name, country, region, latitude, longitude and population. Trimmed to those, the file is 1.6 MB and is kept in the repo. As someone types, the site offers their country's cities that match, the biggest first. No outside service is asked. Two things about the list: it has districts of cities too ("Paris 15 Vaugirard", "Hamburg-Nord"), which are left out; and some cities' names are the local one ("Köln"), so its other names are kept too, for "Cologne" to find it.

**The database.** A sign-up gains one thing, the city picked from the list:

```sql
ALTER TABLE form_entries ADD COLUMN geonames_id integer;   -- the city picked, outside the UK and the US
```

| `form_entries` | org_id | form | city | postcode | geonames_id |
| --- | --- | --- | --- | --- | --- |
| Jane, already signed up for London | 1 | march-2027-04 | Camden | NW1 7AA | |
| Sam picks San Francisco | 2 | march-2027-02 | | 94110 | |
| Ana in Phoenix | 2 | march-interest | | 85004 | |
| Tom in Manchester | 1 | march-interest | Manchester | M1 1AE | |
| Lena in Berlin | 2 | march-interest | Berlin | | 2950159 |

Each person is placed by what their country has: a UK postcode, a US ZIP code, or anywhere else the city's GeoNames id, which gives its country and where it is. Lena's city is also kept as "Berlin", the name she picked, so the staff pages show it as they show anyone's. Which march someone is near isn't stored. It's worked out from their place.

## Phase 5: finding people near a city anywhere

After phase 4, Near finds Ana from her ZIP code and Tom from his postcode, but not Lena: Safe AI Alliance US's Near takes a ZIP code alone. Until this phase, staff find people outside the US by their city's name.

- Near takes a city anywhere, from the same list, and finds people placed by a city. They're placed by the city's id, not its name: a name alone is looked for among US towns, which need their state, so "Berlin" is kept as not found today.
- Staff get a page of the places people asked for, each with how many.

Until phase 6, when a city's march is set up, staff tell the people near it themselves: Supporters' People, Near, within 50 miles, then a broadcast to them.

## Phase 6: new marches from the Luma calendar

Each city's march is an event on Safe AI Alliance's Luma calendar. The site reads the calendar, so a march added there becomes one of the form's choices, and choosing it registers someone for it. Nobody changes the code to add a city.

When a march appears, the site emails everyone who signed up for "somewhere else" within 50 miles of it, once each, to say it's on and how to sign up.

## People outside the UK and the US

They're supporters of Safe AI Alliance US, like anyone who signs up with it. Staff pick them out, or leave them out of a send about a US matter, by the form and their city. Because the tick and the policy say their details may be passed to the group organising a march near them, they can later be moved to a waiting list, or to an international organisation of their own.

Nightingale's further lists of supporters come in through Import sign-ups, as now, and need no code.
