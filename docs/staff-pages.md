# Staff pages

How the staff pages are laid out: their kinds, the grid and its widths,
cards, strips, tables, lists, filters and the rest. Read it before building
or changing a staff page. The site's look as a whole, its colours, type and
buttons, is in `docs/style-guide.md`.

## Staff pages

Every staff page is laid out from the same few pieces, so a component added
or removed doesn't bring a width, a box or an alert of its own. A
component's look is its own. Where it sits and how wide it is belong to
the page. The gallery's staff groups show each piece, and each page built
from them.

### Kinds of page

Every staff page is one of these kinds, and says which: its `page.tsx`
returns `ui/Page` with its `kind` (`lib/staff-page-kinds.ts`). A page's
kind is how it starts and how it's laid out, so a new page starts from the
kind it is, not from a design of its own. The gallery's staff kit has a
skeleton of each.

| Kind         | What it is                                                 | It starts with                                 | Then                                                                     | Such as                                                       |
| ------------ | ---------------------------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------- |
| `list`       | Everything of a kind, to search and filter                 | the head                                       | tabs if it has views, the filter bar, the list frame, the window's width | Supporters, Politicians, Sent emails                          |
| `month-list` | Things we made, newest first under their months            | the head, with the button for a new one        | a row for each, with its counts (`ui/DatedRows`)                         | Mailings, Campaigns, Conferences, Asks, Past imports          |
| `record`     | A main thing, which other pages lead to and count          | the trail, then the band                       | cards on the grid                                                        | a supporter, a politician, a mailing, an ask, a scheduled job |
| `item`       | A lesser thing, a part of a record or one run of something | the trail, then the head with a line of facts  | cards on the grid                                                        | a letter, a one-off thread, a broadcast's copy                |
| `form`       | Something to fill in                                       | the trail, if it's under a page; then the head | one card with help beside it, or numbered cards for steps                | New ask, a draft mailing, Import sign-ups, Erase              |
| `board`      | Cards or tiles of a kind, side by side                     | the head                                       | an `even` grid                                                           | the dashboard, Scheduled jobs, Your account                   |

A draft mailing or broadcast is at its record's address, so its page says
`record`, and is laid out as a form until it's sent.

### The head

The head (`ui/PageHead`) starts every page but a record's, with the same
places on each, so a title is where the last page's was:

- the title, with tags beside it for how the page's thing stands;
- under it in grey, what the page is, in a line or two with no full stop,
  which can say where what it shows comes from, with a link there;
- on an item's page, its facts in one line, each after a dot;
- at the right, the page's buttons (below, "Where buttons that add go").

Every page the navigation leads to says what it is under its title. A
strip for the whole page goes under the head, never over it. A record's
page starts with the band instead (below, "The band"). No other component
writes an `<h1>`.

### The trail

A page the navigation doesn't lead to starts with the trail to it
(`ui/Breadcrumb`), above its head or band: "Supporters › Jane Smith ›
Erase". Its first step is the navigation's own name for the page it's
under, the one the sidebar marks, so the two agree. Then come the pages
it's reached through, each a link, and last the page itself, which isn't
one. The page says these to `ui/Page` (`under`, `via`, `here`), which
draws the trail.

`tests/checks/staff-page-kinds.test.ts` fails on a page that doesn't say
its kind, on a trail that's missing or disagrees with the sidebar, and on
an `<h1>` outside the two heads.

### The grid

The grid (`ui/Grid`) has six columns on a wide window, and two on a narrow
one. Everything boxed is an item of a grid and says how much of the row it
takes: a sixth, a third, a half, two-thirds or all. On two columns, a
sixth takes one column and anything wider takes the row. So a phone shows
the dashboard's tiles two to a row, and cards one to a row.

Items are as tall as what's in them. A grid of things of one kind side by
side (the dashboard's tiles, the import jobs) is `even`: each item is as
tall as its row.

A new page is laid out on the grid, where the content keeps to a width so
the columns don't stretch on a big monitor, and its sections are cards the
full six columns wide, even a section that's a short table. The exception
is a list whose table needs the room, because it has many columns with
filters over them (the supporters, the politicians). That list takes the
whole width, and its filters are as wide as its table.

### Widths

A component never sets its own `max-width` or `width`: the grid gives a
box its width, and anything read line by line (a form, a short list) takes
the measure, `var(--staff-measure)`. `tests/checks/staff-widths.test.ts`
fails on any other `max-width`, but for the few it lists with their
reasons.

### Surfaces

Each surface means one thing:

| Surface                        | Look                                       | For                                                                                                                                  |
| ------------------------------ | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| The page                       | the background, no box                     | headings, prose, the history, tables                                                                                                 |
| A record (`Card`, the default) | white                                      | the thing a page is about, or a thing to open: an MP's or a supporter's facts, an import job                                         |
| An aside (`Card look="aside"`) | the second tint, `--surface-2`             | what sits beside a record: an MP's campaigns, a supporter's mailing lists                                                            |
| A log (`Card look="log"`)      | the palest of the accent                   | a history, each entry ruled from the next                                                                                            |
| A tile                         | white, bordered, an item of an `even` grid | sets of like things: the dashboard's numbers                                                                                         |
| A strip (`ui/Strip`)           | the tone's tint, no border                 | how something stands: green done or signed, amber waiting, red broken, blue going on now, plain neither; dark, a mode the page is in |

Every card has the same edge. Only its fill changes, and only among the
three card looks in the table, all warm. Colour stays for meaning: the
accent for what you can press, the status colours for state.

When the asides beside a record are more than one card, such as a letter's
ask over its history, they stack in a `Column` (`ui/Grid`) that takes the
rest of the row.

### No box under or beside a box

No box sits under or beside another, except a card or tile in the same
grid. A card holds strips, rows and fields, never another card. So every
section of a page is a card, with its heading the card's title: a
supporter's events and letters, an error's message, your sessions. A
heading loose on the page is over several cards, never over one section's
content.

### The band

A record whose page is about it alone (a supporter, a mailing) starts with
a tinted band (`ui/Band`). It has the record's title and a tag, its facts,
and at their right its numbers in one white box (`ui/Counts`). A fact has
a quiet line under it, which can say more of the same fact so it needs no
fact of its own: who a mailing is from has what sent it under it ("via
Gmail"). Each number is a link to what it counts. When the list under the
band is the record's own, as a mailing's recipients are, each count is a
filter that toggles.

What can be done with the record, such as Watching, Copy or Edit, is one
group of small joined buttons at the top right of its page
(`ui/CornerActions`). What else can be done with a page or a row, besides
its main buttons, is in the menu behind a "⋯" (`ui/MoreMenu`).

### Rows in a card

A card that lists things has rows (`ui/Rows`), each ruled from the next:

- the main line, which names the thing and leads to it;
- under it, a quieter second line of what else there is to say;
- at its right, something of the row's own: a button, or how it stands.

What ends the rows lines up down the card. A thing named by its day has
its date first, before the main line, and the dates line up too. The
card's title says what the rows share, and its action can be how many
there are. Something that's compared down its columns, such as a
supporter's events with their dates, is a table in the card instead
(`ListTable`).

### A form in a card

A form of one step is a card, two-thirds of the grid, with a card of help
beside it, an aside: New ask has its preview there, and Erase what's
erased and what's kept. A form in steps is numbered cards the full width
(`ui/Numbered`). A form that can't be undone says so in a red strip at the
top of its card, over its fields.

### Nothing to show

That there's nothing is said one way (`ui/Empty`): the page's own words,
in grey, at the size of the text around them, where the content would
start. In a card it's the card's one line. A list keeps its frame
("Lists", below). It's never small print, nor the page's ordinary text. A
strip is for how something stands, so it isn't for an empty list.

### Status colours

A colour means how a status feels, the same everywhere:

- red is bad: something broke, or a message made someone opt out;
- amber is sad: it couldn't reach them, as their address or number is dead;
- green is good: it arrived, was read, was answered or replied to;
- blue is for staff to do (a reply to check), or going out now (Sending);
- grey is normal: sent, scheduled, or not sent as expected (they'd opted
  out before, an address already blocked, we cancelled).

A status is said in a tag, a lozenge of its colour (`components/ui/Tag`).
A count of them has its number on the same colour as the tags of those it
counts (`ui/Counts`), so pressing a count lists tags all that colour, and
each record has one tag, so it's in one count. A tag says why after a
colon where there's a why: "Opted out: pressed Stop", "Not sent: consent
ended". A broadcast's copies, a mailing's letters and a campaign's letters
all follow this, from one set of states (`docs/concepts/letters.md`, "How a
copy went"): on its page, its counts in two groups, those that went and
those that didn't, each under its total (`CountGroups`); in a list, only
the red, amber and blue counts as tags, the rest folded behind how many
are fine (`NeedsAndFine`).

Each kind of record's status tags come from one function, used wherever
the record is shown, so a letter reads the same in a mailing's list as on
its own page (`LetterStatus`).

### Strips, not alerts

A strip (`ui/Strip`) does one of these jobs:

- On the page, anything that needs a person is a red or amber strip, with
  its icon at the left and its button at the right; news is green. A page
  has one at its top for each notification waiting there
  (`NotificationStrips`), an MP's page has one at its top when their
  address is blocked, and a form has one for an error after it's sent.
- Inside a card, a strip is that thing's state: a broadcast that's
  waiting on WhatsApp or has stopped, a draft that can't be sent. A strip
  that's an answer, not a warning, leaves out the icon.
- After something a person did, a strip says how it went: green when it
  worked, amber for a warning, red for an error. One that's read out as it
  appears, with room of its own above and below, is an `Alert`
  (`ui/Alert`).

A strip on the page itself, not in a card, is spaced from what's above and
below it as the grid's cards are, so a page puts it there with no margin
of its own.

### Progress and a pause

How far something has got is a sentence over a thin bar (`ui/Progress`):
blue while it's going out, green for answers. It goes in its own card
under a band, and is thin in a list's row.

Something going out that has nothing going for now, such as a broadcast at
a day's limit, looks the same wherever it's shown. Its bar is grey, with
words that say it's waiting. In a list its row leads with that in amber,
over what it waits for or till when, in place of the blue "Sending now".
On its own page an amber strip with a clock says why in full, under the
bar.

### Drawing the eye

When a page opens on something a person just did or picked, that one thing
pulses once in the accent's tint and settles. The pulse is short, starts
just after the page appears, and never repeats. It's a change of colour,
not a movement, so it stays with motion turned off. What a link picked
out does it, such as an ask on an asks list, and stays tinted
(`components/ui/Picked.module.css`). So does a notice that opens after
something happened, which fades to plain.

### The dashboard's numbers

A tile leads to a page that shows the same number (`TILES` in
`lib/dashboard/dashboard.ts`): a tile saying 12 opens a list of 12. So a tile
counts what its list has a row for, with a person or a politician counted
once, and its link carries the window chosen. Every staff member sees every
tile the organisation has, as stats, whatever parts they can open, so a tile's
link may lead to a page they can't open, which says so. A filter added only
for a tile's link is hidden ("Filters", below). A bar by campaign has a part
for every campaign it counted, so its legend adds up to the number, the last
few together once there are more than its colours.

### Tables

A table (`components/ui/Table`) is white with every other row tinted, so
the eye keeps to a row across. A cell's content sits at the cell's top, so
the lines of text in a row start level, however many lines each cell wraps
to.

A table whose rows hold buttons, checkboxes or fields is `align="middle"`
(the accounts table, your sessions). A control is taller than a line of
text. With everything at the top, the text beside a button would sit
higher than the button's label, and the row would look uneven. Centred,
the text lines up with the control's middle.

### Lists

Every list is one frame (`ui/ListFrame`), so no list designs its own
table. A list says its columns once, as data (`ListColumn`): for each, the
heading, the cell, and the value in a download. The frame draws the count
and Download over the table, the striped table with its sorting, and the
paging under it. What it holds to:

- A table too wide for its window scrolls sideways, on a laptop as on a
  phone. No column is hidden or moved under another to make it fit. A
  row's buttons stay at the window's right edge while the table scrolls
  under them, except on a phone, where they'd cover too much of the row.
- A short column (a house, a date, a count) never wraps, so the long
  columns take the room. A column of words says so (`words`), and keeps
  room for a few of them on a line. Without it the browser squeezes every
  wrapping column to its longest word before the table scrolls, and a name
  stands four lines tall.
- A date never breaks across lines, nor a time with it. A date or a time
  drawn on its own, in a cell, a fact or beside other words, is a `When`
  (`ui/When`), which writes it the way of the organisation whose page
  it's on. The storyboard fails on a date on two lines
  (`docs/storyboard.md`, "The storyboard").
- Words too long for a row are cut short, with "…" in a small pill after
  them that unfolds the whole in their place (`ui/Shortened`). Not
  words that are the way to the row's page, which keep their click and
  show the rest in a tip ("Hover or click", below), nor a column whose
  whole text is its point.
- A list with nothing in it keeps its frame, so a page doesn't change
  shape when its filters find no one: the count, the headings, and under
  them one row with the list's words for it in grey. When a search or a
  filter emptied it, the row has Clear filters too.

Buttons that act on what a list's filters found ("Mail these 42…",
Download) sit over the table, in the frame's count row. A page whose list
isn't a table has Download (`ui/DownloadMenu`, the same button) beside its
title's button instead. A downloaded file is named for the list, its
filters and the time, and has every page the filters find. Downloads of
supporters, their letters and their blocked addresses go in the audit log.

A table that isn't a whole list, inside a card, is a `ListTable`, or a
plain `Table`. It is striped, with no count or downloads.

Columns go in the same order in every list: who it is, then how it
stands, then counts, then when. Some things move from that order:

- The times that date a status, such as when a letter was sent and when
  it was replied to, can sit beside the status instead, to be read with
  it.
- What we add of our own to a record from elsewhere (our process, not the
  thing itself) comes after what the record says. An event's owner and
  doc come after Luma's name, place, tags and who's going.
- What a row's Edit changes goes last, just before Edit, so it sits by
  the button that changes it: an event's owner and doc, or an account's
  permissions.

What the first column is depends on the row:

- Where a row has a page of its own, the first column leads to it, so
  there's one place to click to open it: a supporter's or politician's
  name.
- A row with no name, such as a letter, starts with its status, then a
  link to it ("Letter →"), and then who it's from and to.
- A list read by time starts with when instead. A log is read newest
  first, and the time is all that identifies a row: the audit log, an
  import's runs, a history.
- Something that happens on a day, such as an event, is named by its date
  as much as by its name. So its date comes first and its name straight
  after, still leading to its page: when, what, where, then the rest as
  usual.

If people say the date when they mean the thing, the date goes first;
otherwise it goes last.

Columns the filters fix are left out, as in the politicians table: the
house column under a house tab, the party column with one party found. It's
the filters that decide, never the rows on the page, which may agree by
chance. A choice that's left out fixes nothing.

### Filters

Every list's filters are the same bar above it (`ui/FilterBar`), and a
list's own filters component only says what its filters are. The `Filter`
type in `lib/staff-list-filters.ts` says what each kind of filter does.
What the bar holds to, and when a filter is which kind:

- The search box comes first, its button, Search, beside it. Until
  something's typed, the box says what it searches ("Name, email or
  phone"). A search waits for the button, or Enter, so the list doesn't
  change while someone types.
- Only the filters that are on are shown, each as a chip with the
  filter's name and its choice: "Party: Labour". A filter is on when it
  isn't at its default, so a glance at the chips says what the list is
  filtered by. "+ Filter" lists every other filter.
- A filter has the name of the column it filters, and the filters come in
  the columns' order. Not every column gets a filter, only those someone
  will filter by. A filter with no column of its own goes beside the
  column it's about: Near and MP by Place, Event by Luma events.
- A filter that makes sense more than once (a party, a nation, an event)
  can be chosen again. It finds what has any of its choices, whereas
  different filters must all match. All it finds are on one chip, "Party:
  Labour or Green". It can also leave choices out, on a chip of their
  own that says "not". Where a record has only one value of a filter
  (`oneEach`: a nation, a party), finding one value already leaves the
  others out, so the filter only ever has one chip.
- A filter with too many choices to read (`searchable`: the events) has a
  search box over its choices, and shows none of them until something's
  typed.
- A filter can come after another (`after`), as an ask's answer comes
  after the ask. Once the first is on, the two are one chip in two
  halves, and the second goes when the first does.
- A filter that only a dashboard tile needs, and that isn't useful on its
  own, is hidden as a rule (`linkedOnly`). It's on only when the tile's
  link turns it on.
- A filter that matters most has its own button (`own`) before
  "+ Filter". The supporters list's Consent is one, as it's what a
  broadcast needs.
- A filter whose finding can't change in a mode is `locked`, and says why
  on hover. Consent is locked while the list is choosing who a broadcast
  goes to, because the broadcast's writer is where it changes.
- Clear filters comes last, and shows while anything is on. It empties the
  search, every filter and the sort. A tab over the list, such as the
  politicians' houses, isn't a filter, so Clear filters keeps it.
- Every choice is a link, so the URL holds the filters. A new filter
  starts from the first page.
- Filters shown where they can't be changed, such as who a mailing is to,
  are `Pills` (`ui/Pills`): the chips' look without their menus.

Politicians, Supporters, Events and the audit log have saved filters
(`ui/SavedFilters`, and `docs/concepts/staff-and-jobs.md`, "Saved filters"), a
lozenge at the right of the bar's first row. It's named for the saved
filter that's loaded, with "edited" after the name once it's been changed,
and offers to save only when there's something to save. Clear filters
unloads a saved filter too.

### Tabs

Tabs (`ui/Tabs`) are views of one list, side by side over it, with the
chosen one underlined: the politicians' houses. A list has at most one row
of tabs, for the one choice people make most.

### Choosing something for another part of the pages

Sometimes one part needs a set of things chosen with another part's full
tools: who a mailing goes to is chosen with the politicians list's tabs,
search and filters. It doesn't get a lighter copy of those tools. The
person is sent to the list itself, in a choosing mode, and comes back with
what they chose.

The mode is in the address (a draft's ID, `mailing=12`, on the politicians
list), so the tabs, filters and pages all keep it. Each row has a tick
box, and a tick is saved as it's clicked. What's ticked is what's chosen,
never what the filters find, so the person can search for one, tick them,
and search for the next.

Apart from the tick boxes, the page is as it always is, with two dark bars
added, each held in place as the page scrolls. The one at the top
(`ChoosingHead`) says what's being chosen, what for, and how to stop. The
one at the foot of the window (`ChoosingBar`) says how many are ticked,
and has the button on to what they're for ("Write to these 5"). The
page's own button for the same thing is hidden, so there's one way on.

The supporters list chooses who a broadcast goes to with the same two
bars, but with no ticks. There the filters say who, and the button at the
foot keeps the filters for the draft. A new choosing mode uses these two
bars too, not a design of its own.

### Where buttons that add go

Where a button sits says what it adds to, so there are four places, one
for each kind of adding:

- **A new thing of the page's kind: at the top right** (`ui/PageHead`).
  A page where people make new things of its kind (Mailings, Asks) has
  one button for it, at the right of the page's title. It's the first
  thing seen, and it stays in the same place however long the list under
  it grows. It's the page's one primary button. Its words are the title
  of the page it starts, "New mailing" or "New ask", so the button and
  the page it leads to say the same thing. It has no "+": "New" already
  says it.
- **More to what a list shows: in the filter bar.** "+ Filter" ends the
  row of chips, and what it adds is a chip among them.
- **A part of the thing being written: in the section it belongs to.**
  "Add files" is in the attachments' box, where the files then show. The
  letter's "+ Only for those who…" is beside the letter, next to the
  fields, which are the other things put into a letter.
- **A row of a short table kept in place: the page's main button, its
  form in a bubble.** On Staff accounts, Add staff is at the title's right
  and opens a field for the address. Type the address and press Add, and
  the row is there, with no page to go to.

"+" marks a small control that adds to something already on the screen,
a filter or a part of the letter, never a button that makes a new thing.

### A thing's name leads to it

Wherever the name of something with a page of its own is shown, such as a
campaign, an ask or a politician, the name links to that page. So a thing
that looks the same goes to the same place. These go with that rule:

- A number can go elsewhere, to a filter or a list of what it counts.
- A link to somewhere else has words of its own ("See it", not the name).
- A letter or email with no name of its own is opened by "Letter →",
  everywhere. Its status stays plain words beside the link, so a status
  never looks like a link. A politician's answer in their history is plain
  too.
- A one-off thread has its subject as its name, so the subject is what
  opens it. The exception is Correspondence, where the thread is among letters
  and is opened as they are, by "Thread →".

There's one exception to the rule. A name in a choice, such as a menu's
option, picks the choice instead. A name is a link for everyone, as
someone who can't open its page gets the page that says so.

A staff member is named the same way on every page, with `StaffMember`
(`ui/StaffMember`), or `StaffSentence` in a sentence.

### Popovers, not modals

Anything a button opens (a menu, a small form, or the few words behind a
"?") is a bubble hung from that button (`components/ui/Bubble`, or
`ui/Menu` for a list of choices). So it opens where the person is looking,
and the page stays in view around it. It's never a box in the middle of
the window, which takes people away from what they were doing and hides
what they'd want to check against. The one exception is a browser too old
to anchor a bubble, which shows it in the middle as a fallback. A choice
that needs confirming is confirmed in place, as Delete draft is pressed
twice.

A row's Edit opens its form in a bubble hung from the button, over the
table, with Save and Cancel (the events' owner and doc, an account's
permissions). The row never turns into its form: the cells would change
size, and the whole table would jump. A row holds no field of its own
either, as a field takes a column's width from the words: a blocked
address's "Unblock…" opens a bubble that asks why, with Unblock and
Cancel.

A bubble you click open to work in or read has a pointer up to its button.
Its pointer says what it belongs to, which matters most where the same
button is down every row, as {} is down a history. Two things have no
pointer. One is anything that is a control opened out (`ui/Menu`): a
dropdown of choices, or a date picker's calendar, which is the field's own
and not something about the thing beside it. The other is a tooltip that
comes and goes with the mouse. On staff pages that's the rule. On the
public pages, which each have their own look, it's only a guide.

### Hover or click

What doesn't fit where it's shown is cut short, and the whole of it comes
on a hover or a click. There are three cases, and nothing uses the
browser's own slow hover (`title`) but the × on a part in the letter
editor, which the editor draws itself, out of React's reach:

- **An icon with no words**, such as a ×, the map link or the editor's
  buttons: a tip names it on hover, keyboard focus or a tap (`Tip`,
  `components/ui/Bubble`).
- **A short thing cut short**, such as a name, an address, a title or a
  pill, whether or not it's a link: it ends in "…", and a tip shows the
  whole of it, only while it's cut (`Tip`'s `cut`). Its click, if it has
  one, still does its own thing.
- **A long piece of text cut short**, which you sit and read, such as why
  a letter bounced or an email's subject: a "…" pill after its start that
  opens the whole in its place on a click, and closes it again
  (`ui/Shortened`).

A tip may also say a few words about something that its own words don't,
such as a hint on a field. It never repeats words already on the screen.

### JSON from the database is shown in words

A column of details stored as JSON (`Logged.tsx`), as the audit log's
details and a letter's history are, is never shown raw. Each field gets
its label in bold from the copy, then its value in words: a status by its
name, a date as a date, someone linked to their page. A field with no
label in the copy shows its key as stored, so nothing logged is hidden.

Beside the words, a {} button (`LoggedJson`) opens the JSON exactly as
stored, in a bubble by the button. That's the fallback, for checking
exactly what was recorded, or for a field the words don't cover yet.

### A history

A history (`LetterHistory`) is a letter's events, newest first, each with
its fields in words and a {} for what it recorded. Every email in it says
who it went to, and its tag says what sent it or brought it in, Postmark
or Gmail.

An entry that belongs to another goes under it, a size smaller:

- A reply's relay goes under the reply: every entry naming the reply's
  message in Gmail.
- The supporter's copy (sent, held, bounced, delayed) goes under Sent.
- A notice to the supporter goes under what it tells of. A notice that the
  letter bounced goes under the last bounce before it, and a notice that
  it went again goes under the last Sent.

Anything else stays in the list, in its place. So does a notice with
nothing before it to go under.

### A job's log

A job's runs are rows under a heading for each day, newest first
(`RunList.tsx`, laid out by `lib/jobs/run-log.ts`). A run's row has its
time, then how it ended, in words after a dot of its colour, then what it
found or why it failed. The newest run's detail starts unfolded, as that
run is how the job stands.

A job that runs every few minutes makes many runs a day, nearly all
alike, so its page gathers them for a problem or a change to stand out:

- A stretch of runs that found nothing is one muted row, with its time
  range where a run's time goes.
- A routine run is a row like any other, but routine runs further down
  the page fold into one muted line, which opens to a row each.
- A run that failed or had problems always has a row of its own.
