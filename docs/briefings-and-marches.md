# Briefings and marches

How the weekly briefings and the march sign-up are built, and the rules
they have of their own. Read it before adding a week's briefing or working
on a march's pages. How they look is in `docs/style-guide.md` ("Parts with
a look of their own").

## Parts with rules of their own

Two parts of the public site are built to a design of their own, the
weekly briefings and the marches' pages. Each follows every rule in
`docs/code-rules.md` and `docs/style-guide.md` except where its section
says otherwise.

### The weekly briefings

`/campaigns/briefings` follows its designer's A4 layout, which comes as an
HTML page each week (`docs/style-guide.md`, "Parts with a look of their own").

- **A briefing is data and its kit.** Each briefing's file,
  `lib/content/pauseai-uk/briefings/<slug>.tsx`, gives its week and key
  stories as data (`defineBriefing` in `define.tsx`), and writes the rest
  with the pieces in `components/briefings/`. A new chart is a new
  component there.
- **Colours by topic.** The `--briefing-*` tokens are the design's palette,
  one a topic. A box sets `--tone` on itself (`toneStyle` in `tone.ts`),
  and what's in it draws in that colour.
- **Plain elements styled by the sheet.** `BriefingSheet` styles the
  paragraphs, lists, headings and source marks a briefing is written in,
  inside `:where()`, so any piece's own class outranks them. A box spaces
  what's in it with its `gap`.

#### Adding a week's briefing

The designer sends the week's briefing as one HTML page. Each week's is
written the same way, so the briefings stay alike:

1. **A branch of its own**, `briefing-<13th>-<20th>-<november>`, from
   `npm run worktree`.
2. **A file named for the week**:
   `lib/content/pauseai-uk/briefings/ai-news-weekly-briefing-13th-20th-november.tsx`,
   with that as its `slug`. Its `title` is "AI News Weekly Briefing -
   13th-20th November", with hyphens, whatever the HTML's `<h1>` has; its
   `date` is the week's last day, the Friday; its `author` is the byline's
   name. List it first in `index.ts`.
3. **Its week** is the masthead's calendar: Monday to Friday, each day's
   events, `what` as the calendar words it, `tone` by its dot's colour
   below. The calendar rings each day with something on, whichever days
   the design rings.
4. **Its key stories**: each bold lead is a `lead`, the words after it its
   `body`.
5. **The rest, piece by piece.** Each `<section class="box ...">` is a
   `BriefingBox`, its tab's words the `title`, its class the `tone`. Inside
   it, what the design's classes become:

   | The design's                          | The kit's                                                                              |
   | ------------------------------------- | -------------------------------------------------------------------------------------- |
   | `h3` with `<span class="accent">`     | `h3` with `<Accent>`                                                                   |
   | `.lab`                                | `<Subhead>`                                                                            |
   | `blockquote.q`, `.who` under it       | `<BriefingQuote who="…">`, `size="small"` when two are side by side                    |
   | `.grid2`                              | `<BriefingColumns layout="even">`                                                      |
   | `.split`, text and a quote            | `<BriefingColumns layout="aside">`                                                     |
   | `.split`, text and a drawing          | `<BriefingColumns layout="figure">`                                                    |
   | `.bottom`, two boxes in a row         | `<BriefingColumns layout="pair">`                                                      |
   | `<figure>` across the box             | `<BriefingFigure>`                                                                     |
   | `<figure>` in a column beside text    | `<BriefingFigure beside>`                                                              |
   | `.flags` after a heading              | `<BriefingFlags>` under the heading                                                    |
   | `.cols2`                              | `<ColumnList>`                                                                         |
   | `ul.sub`                              | a `ul` inside the `li`                                                                 |
   | a dashed frame round a story          | `<BriefingInset>`                                                                      |
   | a last line under a dashed rule       | `<Aside>`                                                                              |
   | `.item`'s dashed rule between stories | nothing: the next `h3` starts the story                                                |
   | `.nextcal`                            | `<WeekCalendar>` above the list of dates                                               |
   | `<sup class="c"><a href="#s4">`       | `{cite(4)}`, `{cite(1, 7)}` for two                                                    |
   | `.sources li id="s4"`                 | `<li id="source-4">` in `<BriefingSources>`, `<i>` as `<em>`, links `rel="noreferrer"` |

   The tones by colour: blue `#1f6aa5` parliament, purple `#7b4f9d`
   industry, teal `#0b8a84` international, red `#b3261e` risk, green
   `#5b9a3c` good, grey `#4b4b48` diary.

   The words are the author's final copy, not placeholders, copied exactly, but
   straight quotes and apostrophes made curly (“ ” ‘ ’). A link to the
   march is `MARCH_PATH` (`lib/content/pauseai-uk/redirect-addresses.ts`).

6. **Its pictures**: `node scripts/briefing-images.mjs <file.html>` lists
   the drawings; name them, in that order, with `--figures`, and give the
   flags' two-letter codes with `--flags`. It writes each drawing as a PNG
   in `public/pauseai-uk/images/briefings/`, in the design's font, and prints the
   width and height for its `BriefingFigure`, and adds any flag missing
   from `flags/`. A figure's `alt` says what the drawing says.
7. **Something the kit lacks** is a new piece, or a variant of one, in
   `components/briefings/`, with its example in the gallery
   (`app/(sites)/pauseai-uk/(tools)/gallery/_examples/briefings.tsx`), a test in
   `briefings.browser.test.tsx`, and a frame in a flow of
   `tests/storyboard/briefings.spec.ts`, whose line in `docs/storyboard.md`
   says it. Look at it in the gallery first: it may be there already.
8. **Check it.** `lib/content/pauseai-uk/briefings/index.test.tsx` checks every
   briefing cites only the sources it lists, numbered in order. Then the
   gate, and a look at the briefing's frames on both viewports beside the
   design's HTML.

### The march sign-up

The marches' pages (`app/(sites)/pauseai-uk/(march)/demonstrations/`) are a
sub-site in the site's style, with a few looks of its own
(`docs/style-guide.md`, "Parts with a look of their own"). The sections both
sites' marches use are in `app/(sites)/_components/`. PauseAI UK's pages
are in `pauseai-uk/(march)/`, and the March to Freeze AI's in
`safeai-us/`.

A shared section has no organisation's words or pictures of its own: the
page that draws it hands them in (`ORGANISATION_CONTENT` in
`oxlint.config.mts`). The form is one. Each march hands it its words
(`MarchFormCopy`) and what it asks (its sign-up's `asks`, a
`MarchFormAsks`), such as whether it has to have a postal code, and the
route that takes it checks it by the same.

Each march has a page, named for its month. The next march's is the
sign-up, and a past march's is a record of it. Every march's facts are in
one table, `MARCHES` (`lib/marches.ts`), every organisation's: its Luma
event, its form, when and where it is, and its sign-up while it's to come
or its record once it's over, one of them `null`. Its date is written once,
as when it starts and ends, and every way a page says it is worked out in
its organisation's country's way.

A march to come is called what its Luma event is called, and is when that
event says it is. Its pages ask `marchNow()` (`lib/events/march.server.ts`),
which reads the event's name, start, end and time zone from its public page on
Luma, where the guests come from too, and keeps them for five minutes. Its
name is Luma's without a year at its end or a city after a colon: "March to
Freeze AI 2027" and "March to Freeze AI: NYC" there are the March to Freeze AI
here. What's written in `MARCHES` is used when Luma
can't be reached, and for a march that's over.

So when a name, date or time changes on Luma, these change on both sites
within five minutes, with no deploy:

- the page's title and description, and its hero, whose title is the name in
  two parts (`marchTitle()`);
- On the day, and the goal's date among the turnouts;
- the event listing for search engines, and the share card;
- on March to Freeze AI's form, the line under each city's lozenge and the
  note after registering.

These are written by hand, so they have to be changed too:

- the page's own address;
- the link previews' pictures (`npm run march:preview`);
- the share message's line with the date
  (`lib/content/pauseai-uk/march-signup.ts`);
- the march banner on the public pages, in `MARCHES` (`marchBanner`,
  `lib/content/pauseai-uk/march.ts`);
- PauseCon's words about the march;
- what a form's entry says of the march on the staff pages and the contact
  preferences page (`lib/supporters/forms.ts`);
- the hero and bar of March to Freeze AI's own site.

The form's spec, its count and its pages all read `MARCHES`.
`lib/content/pauseai-uk/march.ts` names PauseAI UK's, where `march` is the
next one, which `/march` leads to. The sub-site's exceptions to those rules:

- **One stylesheet for the sub-site.** Its components share
  `march.module.css`, beside them, written in the order its rules cascade,
  and take their classes through `m()` (`_components/classes.ts`). Its
  element styles sit inside `:where(.frame)`, and every page of the
  sub-site is in that frame (`MarchSignupFrame`), so they reach nothing
  outside it.
- **Its own fields.** The march's form's controls are its own, drawn to
  match the site's, not the kit's (`tests/checks/form-controls.test.ts`).
- **PauseCon's pages are in it.** PauseCon UK 2027's page and its sign-up form
  (`app/(sites)/pauseai-uk/(march)/pausecon-uk-2027/`) share the frame, the
  bands, the type, the orange button and the hero. What only they have is in a
  stylesheet of their own beside their components, and the form's fields are
  the kit's.
- **The March to Freeze AI.** Its site is in its own
  folder (`app/(sites)/safeai-us/`), with a layout that has none of
  the site's header or footer. Its page is mostly the marches' sections,
  given its words through their props, and its stylesheet,
  `freeze.module.css`, turns the orange, the accent and the buttons to its blue.
- **Where to march is asked on both sites' pages.** Each hero has a button
  for each place (`SignupWhere`): each city with a march, and someone's own
  city, to be told of a march near them. `MARCH_PLACES`
  (`lib/events/march-places.ts`) lists them. The page's own march is first, and
  filled in its site's colour. Each button goes down to the form with its place
  chosen, as the two share one choice (`FreezeChoice`), which says whose
  march's page it is. How many have registered, under the buttons, is of every
  city's march together, on both.
- **The form is the same on both** (`FreezeSignupForm`), in each site's
  colours. It asks where someone will march, as a row of lozenges, the page's
  own march first, each with how many are going: each city with a march, or
  somewhere else, which asks the country, any with a city in the list of the
  world's cities, starting on the page's own. Each choice makes one of the
  sign-ups in `FREEZE_SIGNUPS` (`lib/events/freeze-signups.ts`), whose entry
  says whose it is, the form it's kept as, the Luma event it registers for or
  none, what it asks and whether it has the spam check. So a sign-up is kept
  by the same organisation whichever page it's made on. The form says which,
  over a link to that organisation's privacy policy, and a tick given to one
  isn't carried over to the other. A march's is that march's own sign-up, from
  `MARCHES`, and those of the marches in the US are kept as one form. One for no march, to be told of one, is kept as `march-interest`
  by the organisation of the country chosen, and from any other country as
  `march-interest-city` by March to Freeze AI, with the city they pick
  (`FreezeCityField`) in place of a postal code
  (`docs/concepts/supporters.md`, "Form entries"). The country and city fields
  are one box with a list under it (`FreezeCombo`). Each sign-up's words are in
  `lib/content/freeze-signups.ts`. After London's march, PauseAI UK's page
  shows its share card, and every other sign-up is followed by a note that it
  went through.
- **Each site has the form's routes** (`freeze-routes.ts`): beside March to
  Freeze AI's page, and in `/api/march/` on pauseai.uk. The page's own march is
  sent to `register`, every other sign-up to `register/<its id>`, and `cities`
  gives a country's. What happens once one is sent is what every march's form
  does (`answerSignupForm()`). A new place to march, or a new country, is an entry
  in those tables, and whatever it lacks is a type error.
