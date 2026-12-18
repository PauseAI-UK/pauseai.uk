# The March to Freeze AI, in every city

The March to Freeze AI becomes one march in many cities, all on 13 March 2027, from noon to 3 PM local time. It has one page, at marchtofreeze.ai. Safe AI Alliance runs it, as a project fiscally sponsored by Ban RSI, one of Nightingale's entities.

London and San Francisco have marches already. Other cities will follow as groups ask to join (Phoenix has), and each city's march has the same name. Outside the US the marches carry PauseAI's branding.

Someone with no march near them can sign up to be told when one is set up, and for other news. The page promises them nothing more. A group that wants to organise a march reaches us as they do now, not through the site.

## The phases

Each phase is one pull request.

| Phase | What visitors notice | State |
| --- | --- | --- |
| 1. One form for every city | The March to Freeze AI's form, and the top of its page, ask "Where will you march?": San Francisco, London, or somewhere else in the US or the UK | Built |
| 2. The site at marchtofreeze.ai | The site is at marchtofreeze.ai, and its old addresses lead there | Built |
| 3. Sign-ups from any country | "Somewhere else" takes any country, with a city picked from a list. Staff find them by Near, with a city anywhere | Built, but for some of the form's words |
| 4. London's march renamed and moved | London's page on pauseai.uk is the March to Freeze AI, on 13 March | Waits on London's Luma event |
| 5. New marches from the Luma calendar | A march added to the Luma calendar appears on the form, and people near it are emailed | |

The video goes at the top of the March to Freeze AI's page when it arrives.

## The form

It starts on San Francisco. What it asks depends on the choice:

| The choice | What it asks | Whose sign-up it is | What the form says | From phase |
| --- | --- | --- | --- | --- |
| San Francisco | name, email, phone, a ZIP code it needn't have, a tick for texts | Safe AI Alliance US's, for San Francisco's march | names Safe AI Alliance US, and links to its privacy policy | 1 |
| London | what PauseAI UK's march page asks: name, email, phone, a postcode it needn't have, PauseAI UK's tick | PauseAI UK's, for London's march, as if made on pauseai.uk | names PauseAI UK, and links to its privacy policy | 1 |
| Somewhere else, in the US | the same as San Francisco, but it has to have the ZIP code | Safe AI Alliance US's, for no march | as San Francisco | 1 |
| Somewhere else, in the UK | the same as London, but it has to have the postcode | PauseAI UK's, for no march | as London | 1 |
| Somewhere else, in any other country | name, email and their city, picked from a list as they type, with no tick: it's a sign-up for Safe AI Alliance US's updates | Safe AI Alliance US's | that they'll get Safe AI Alliance US's emails, and that their details may be passed to the group organising a march near them, with a link to its privacy policy | 3 |

"Somewhere else" asks the country first, set to the US. It's typed to search or picked from the list. Until phase 3 the list has the US and the UK, and says other countries are coming soon.

Whoever's sign-up it is, the person becomes one of that organisation's supporters, as with any form. On the staff pages someone who signed up for somewhere else isn't a march sign-up: they have a lozenge of their own, "Wants a march nearby", which is how staff list whom to tell when a march is set up.

## Phase 1: one form for every city

Built. With it:

- A march's name, date and times come from its Luma event, kept five minutes, on both sites. What's written in `MARCHES` shows when Luma can't say.
- The count of who has registered, on both sites, is of both marches' events together.
- The March to Freeze AI's site has the Freeze AI logo as its icon and in its bar.
- Near, on Supporters' People, reaches 100 miles, for both organisations.

## Phase 2: the site at marchtofreeze.ai

Built. Luma's and Postmark's webhooks for Safe AI Alliance US are still to move to the new address. The old address answers them meanwhile.

## Phase 3: sign-ups from any country

Built: "somewhere else" takes any country, and for one that isn't the US or the UK, a city picked from a list, with no tick, as a sign-up for Safe AI Alliance US's updates. Safe AI Alliance US's privacy policy is at marchtofreeze.ai/privacy, which every sign-up it keeps links to. Its Near, on Supporters' People, takes a city anywhere by its name, as well as a ZIP code, and finds people placed by a city, so staff can list everyone within 50 miles of Berlin as they can of Phoenix.

Left for people: the words of the city box and of the line by the button outside the US and the UK, which are placeholders. And three things to put to a lawyer: whether saying so by the button is enough to pass someone's details to a march's organisers, as signing up shows a political opinion; whether Safe AI Alliance US needs a representative in the EU and the UK; and which body the policy should name as responsible.

**The list of cities** is GeoNames' `cities15000` (https://download.geonames.org/export/dump/): the cities of more than 15,000 people, and every capital, about 32,000 once districts of cities are left out. It's free to use with credit (CC BY 4.0), which the privacy policy gives. The file is kept in the repo, and no outside service is asked.

**People outside the UK and the US** are supporters of Safe AI Alliance US, like anyone who signs up with it. Staff pick them out, or leave them out of a send about a US matter, by their lozenge and their city. Because the form and the policy say their details may be passed to the group organising a march near them, they can later be moved to a waiting list, or to an international organisation of their own.

## Phase 4: London's march renamed and moved

- **People:** change London's Luma event to 13 March, noon to 3 PM, and to "March to Freeze AI 2027". Both sites follow within five minutes, with no deploy: the page's title, its hero, its date and times, the event listing for search engines, and London's line on the March to Freeze AI's form.
- **Code**, for what doesn't follow Luma: London's page's address, which says `march-against-ai-extinction-apr-27`, moves to one with the new name, and the old address and `/march` lead there. The link previews' pictures are made again (`npm run march:preview`). The date and name written by hand change: the page's description, the share message's line, PauseCon's question about the march, PauseFest's description and the trackers page. `MARCHES` gets the new name and times, as what shows when Luma can't say. Its sign-ups so far stay its sign-ups.

## Phase 5: new marches from the Luma calendar

Until this phase, when a city's march is set up, staff tell the people near it themselves: Supporters' People, the "Wants a march nearby" lozenge and Near, within 50 miles, then a broadcast to them.

Each city's march is an event on Safe AI Alliance's Luma calendar. The site reads the calendar, so a march added there becomes one of the form's choices, and choosing it registers someone for it. Nobody changes the code to add a city. With more than a handful of cities, the top of the page asks where someone is, in place of a lozenge for each city.

When a march appears, the site emails everyone who signed up for "somewhere else" within 50 miles of it, once each, to say it's on and how to sign up.

Nightingale's further lists of supporters come in through Import sign-ups, as now, and need no code.
