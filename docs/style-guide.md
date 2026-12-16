# Style guide

How the site looks, and where that lives in the code.

## Start with the gallery

The component gallery shows every component and its variants as the site
renders them. It's at `/gallery` on a fixture build (`DATA_FIXTURES=1`):
with that in `.env.local`, `npm run dev` serves it at
http://localhost:3000/gallery. It is the reference for what exists. Before
designing or building something, look there: the piece may already be
there, or need only a variant. `docs/testing.md` ("The component gallery")
says how to add to it and picture it.

### One look, one piece of code

Something that looks like something already on the site uses the same
code: the same component, or the same class from it. Never copy its CSS.
Copies drift apart, and the one that drifts is the one that looks wrong.
If what you need is in a feature's own files rather than the kit, move it
to the kit (`components/ui/`, or `app/(staff)/staff/_components/ui/` for
the staff pages) and have both use it. A copy you find while working,
however small, is made one shared piece on the same branch, as the grey
"?" and "i" are `HelpButton`.

The look is in the components, and this file says how to use them. Each
one owns its styles in a CSS module beside it. The only global CSS is
`styles/tokens.css`, which has every colour, space, type size and corner
as a variable, and `styles/base.css`, the element defaults. The rules for
writing styles are in "Styling", below. Where this
guide and the code differ, the code is what visitors see; fix whichever is
wrong.

## Styling

The look itself (colours, type, buttons, cards) is in the rest of this
guide. Look in the component gallery before writing a
component or CSS, as the piece may exist, or need only a variant.

- **Global CSS is two files**, which the root layout imports and nothing
  else does: `styles/tokens.css` and `styles/base.css`.
- **A component owns its styles**, in a `.module.css` beside it. A page has
  no stylesheet.
- **No reaching in.** A stylesheet never selects another component's
  elements, by class, data attribute or tag. To make a component look
  different in a context, give it a prop or a variant (`Button`'s `light`,
  `Section`'s `tone`). Where a container sizes or spaces its children, the
  child reads a custom property the container sets on itself, such as
  `--container-width` or `--button-padding`. A `className` passed in is
  for the component's place in a layout (margins, position), never a
  property it sets itself. Two modules never set the same property on the
  same element: which wins would depend on which stylesheet loaded last,
  and Next doesn't promise an order.
- **`.container` sets only its sides** (its width, side margins and side
  padding), so a module class on the same element can set its top and
  bottom.
- **Every colour is a token.** No hex, `rgb()`/`hsl()` with numbers, or
  named colour outside `styles/tokens.css`, which Stylelint refuses. An
  alpha uses the `-rgb` channels: `rgb(var(--white-rgb) / 0.1)`.
- **In `components/ui/`, sizes are tokens too**, and Stylelint refuses a
  raw `px` or `rem` in a margin, padding, gap, font size or corner there
  ("Using the spacing" and "When a value isn't a token", below). The kit's files not converted yet are listed in
  `stylelint.config.mjs`, to be converted, not added to.
- **Density is a container's.** A screen of tables and filters sets
  `data-density="compact"` on itself, and the kit's pieces inside it are
  tighter. Components take no density prop ("Density",
  below).
- **Fields are the kit's.** Every `<input>`, `<select>` and `<textarea>` is
  one of those in `components/ui/Controls.tsx`
  (`tests/checks/form-controls.test.ts`).
- **Class names in a module are short and local** (`.hero`, `.title`), one
  class deep where the markup allows. State a script or a test reads is an
  attribute (`data-active`, `aria-pressed`, `aria-expanded`), not a class.
- **Classes from content.** HTML that `lib/` writes as strings (press
  logos, blog footnotes) keeps global class names, which the component
  showing it selects with `:global()` inside its own root class. So search
  the whole repo, not only `app/` and `components/`, before deleting a
  class as unused.

## The look

The site is warm and light, and its pages are about people. It has to look
serious, as we are credible and organised, and friendly, as we are open
and hopeful. It takes its cue from the brand image, a white dove against a
warm terracotta sky with bold black type.

- Backgrounds are light, with warm undertones. The header and footer are
  the dark parts.
- Headings are heavy and large, and body text has room between its lines,
  so a page's order is plain at a glance.
- There's plenty of space, and nothing on a page that it doesn't need.
- Depth comes from soft shadows, never from heavy borders or effects.
- Photos of people, rounded corners and warm colours keep a page about
  people, not technology.

## Colours

Every colour is a variable in `styles/tokens.css`, and the gallery's
tokens page (`/gallery/tokens`) draws each one. Stylelint refuses a hex,
`rgb()` with numbers or a named colour anywhere else, so a new colour is a
new token there. An alpha uses a token's `-rgb` channels:
`rgb(var(--white-rgb) / 0.1)`. Use a colour that's there before adding
another.

The palette is the brand image's. The terracotta sky is the accent, the
dove's white is the surfaces, and the black type is the text colour.
Every colour is warm, with no blue-greys or cool neutrals.

| Token              | For                                                 |
| ------------------ | --------------------------------------------------- |
| `--bg`             | The page's background, a warm cream                 |
| `--surface`        | Cards and anything else raised off the page, white  |
| `--surface-2`      | Muted sections and asides, a darker cream           |
| `--text`           | Text, a warm near-black                             |
| `--text-secondary` | Secondary text, a warm dark grey                    |
| `--muted`          | Captions and small notes, a warm mid grey           |
| `--accent`         | Links and buttons, the site's orange                |
| `--accent-light`   | Fills in a light tint of the accent                 |
| `--border-strong`  | A border that has to show more, as a ghost button's |

## Typography

Headings are Lato, through `--font-display`, at a heavy weight. Body text
and everything else is Inter, through `--font-text`. Lato is plain and
holds up at heavy weights. Inter stays legible at small sizes. A small
label in capitals, such as a heading in the footer, is Inter with space
between the letters.

`--font-text` is Inter with a stand-in sized to it, so a page keeps its
length when Inter arrives after the page. A rule that sets the text font
uses it; Stylelint refuses `Inter` named anywhere else.

Headings and prose set their sizes in their own components, and headings
scale with `clamp()`, not by breakpoint.

## Spacing, type sizes and corners

All three are tokens in `styles/tokens.css`, and the gallery's tokens
page (`/gallery/tokens`) draws them. Spacing is an 8px grid, with 4px and
12px for the tight places. The type sizes are for interface text (labels,
fields, notes, tables, tags).

In `components/ui/`, Stylelint refuses a raw `px` or `rem` in a margin,
padding, gap, font size or corner: they're tokens there. The kit's files
whose sizes aren't tokens yet are listed in `stylelint.config.mjs`. They
are there to be converted, and the list isn't to be added to. Elsewhere,
use the tokens where they fit.

### Using the spacing

Pick the step by how closely the things belong together: the closer they
belong, the smaller the step. A group's own items are always closer to each
other than the group is to what's around it.

| Step                     | For                                                                               |
| ------------------------ | --------------------------------------------------------------------------------- |
| `--space-1`              | Inside a small thing: a tag's padding, a note after a label, an icon and its word |
| `--space-2`              | Items of one kind side by side: a row of tags, a hint under its field             |
| `--space-3`              | A row of buttons or filters, a compact box's padding                              |
| `--space-4`              | A box's padding, a form above or below the list it filters                        |
| `--space-5`              | A card's padding, cards in a grid, one field to the next                          |
| `--space-6`              | Parts of a section: a heading to what's under it, one group to the next           |
| `--space-7`, `--space-8` | Big blocks of a page, and its top and bottom                                      |
| `--space-9`              | A `Section` band's top and bottom                                                 |

- **Fields, tables and tags use the density's tokens, not `--space-*`**:
  `--field-gap` between a label and its control, `--form-gap` between
  fields, `--table-cell-padding`, `--tag-padding`. Then compact works
  without anything else changing ("Density", below).
- **Space things with the container's `gap`, not their margins.** A
  component sets its own padding, and the gaps between its own children,
  but not a margin round itself. Where it sits is its container's job,
  through `gap` or a `className` for its place in a layout
  ("Styling", above). The exceptions are the few that
  always come after something and bring the space above them: `Hint` and
  `FieldError` (a `--field-gap` under their field), `ButtonRow` and
  `SmallPrint`.
- **Smaller on a phone by whole steps.** At a breakpoint, drop a step or
  two (`--space-6` to `--space-5`), rather than finding a value in between.

### When a value isn't a token

Spacing, type sizes and corners are tokens; most other sizes aren't, and
take whatever value they need:

- **Sizes that aren't spacing**: widths and heights (an avatar, a swatch,
  `--measure-page`), borders and outlines (`1px`, `3px`), line heights,
  shadows and offsets.
- **Space that grows with the text**: in `em`, such as a checkbox lined up
  with its label's first line (`Controls.module.css`). Stylelint allows
  `em`, since it isn't a fixed size.
- **Lining something up with words**: never a nudge, and never one
  keyword applied everywhere. A pixel or two lines up with words of one
  size and is out at any other; and `vertical-align: middle` centres on
  the words' lowercase letters, which suits a small icon but sits
  something as tall as the line (a numbered circle beside a heading) too
  low under its capitals. So:
  - A small icon before words goes in `IconText` (`ui/IconText.tsx`),
    centred on their lowercase letters wherever they are.
  - Anything as tall as the line goes beside its words in a flex row,
    `align-items: center` centring it on the line
    (`components/ui/Numbered.tsx`).
  - Stylelint refuses `vertical-align` but in the files listed as vetted
    in `stylelint.config.mjs` (`VERTICAL_ALIGN_VETTED`), and there only a
    keyword. Adding a file to that list, or changing how one of them lines
    something up, needs its storyboard frame checked by eye against
    main's, zoomed in: crop the same spot from both and compare.
  - Whenever you put an icon, badge or number beside words, however you
    line it up, look at it in a storyboard frame, zoomed in, before
    saying it's done. Check that its middle sits level with the words'.
- **A size measured from something else**: the nav's height in
  `scroll-padding-top`, the heights reserved for the signup form while it
  loads (`OnboardingFormEmbed.module.css`). Say in a comment where the
  number comes from.

Outside `components/ui/`, an off-scale space or type size is allowed when
nothing on the scale looks right, with a comment saying why. Inside
`components/ui/`, Stylelint refuses one. For one of the cases above, use
`/* stylelint-disable-next-line declaration-property-value-disallowed-list -- why */`.

Don't add a token for a one-off. A new token is for a value two or more
components share, and it goes in `styles/tokens.css` with what it's for.

## Borders and shadows

A tag is a pill, an avatar is round, and an image in a card has no corners
of its own, as it runs to the card's edge.

Cards have a thin border in `--border`. There are no heavy or coloured
borders, except for active and focus states and the feature card's accent
edge.

A box that shows a state says so with its tint. The background is the
status colour's `-bg` token (`--status-red-bg`, `--status-amber-bg`,
`--status-green-bg`), and the words can take the status colour. On staff
pages that box is a strip, with no border ("Strips, not alerts", below).
A state never has a thick edge on one side, which bends into a wedge on a
rounded corner.

Only the current state is tinted. A history of past events is plain, so
the one thing in colour is the thing that's true. A past run in a job's
log has only a dot of its colour before how it ended ("A job's log",
below).

Shadows are warm, a brown-black and never a blue-black, from the two
shadow tokens. A card's is slight, it deepens under the mouse, and only
what's lifted furthest off the page, such as a hero image or the cookie
banner, has the strong one.

## Imagery

- Photos are of real people at real events, never stock photos.
- Their colours are warm, a little desaturated and shifted towards amber.
- They show people hopeful and active, not grim.
- A hero's image has a faint warm gradient over it.

## Phones and wide screens

- `.container` (`styles/base.css`) keeps a page's content to a width,
  unless a component narrows the containers inside it by setting
  `--container-width` on its own root.
- A page's reading column is `--measure-page`, and a page of cards is
  `--measure-wide`.
- Most components change at `720px` or `860px`, and the nav switches to
  its burger below `1024px`.
- Spacing drops by whole steps on a phone ("Using the spacing", above).
- Check both: the storyboard pictures every page, and the gallery every
  component, on desktop and a phone.

## Buttons

Every button is `Button`, `ButtonLink` or `ButtonAnchor`
(`components/ui/Button.tsx`), `IconButton` for the round ones, or
`LinkButton` for one that reads as a link (Remove, Undo). Nothing else
styles a button's look. A container that needs its buttons a different
size sets `--button-padding` and `--button-font-size` on itself. A row of
buttons after what they act on is `Actions`. A row centred under a section
is `ButtonRow`.

### Which button

- **Primary, orange** (`variant="primary"`): the one thing a form or a
  page is for: Save, Schedule, Connect Gmail, New ask. One to an area,
  so it's plain what to press.
- **Secondary, no colour** (`variant="ghost"`): anything else beside it:
  Change the time, Disconnect Gmail, a row's Edit, and the first press of
  Delete.
- **Danger, red** (`variant="danger"`): only the press that destroys
  something for good, the second press of Delete.
- **Light, white** (`variant="light"`): a button on a photo.
- **Size.** A form's own buttons are the default size; a secondary one
  beside its primary, such as Delete beside Save, is `small`. Buttons in
  a table's row, a strip or a bar of filters are `small` too. `large` is
  for the buttons that close a section of a public page.
- **A link, not a button,** for going to read or look at something,
  where nothing changes and it isn't what the page is for: a row's name,
  to its own page; a count, to the list it counts; back to the list; a
  section of the page. Anything that does something, or opens a form to
  do it, is a button, even when it goes to another page. So Edit and New
  ask look like buttons, not links (`ButtonLink`; in the staff pages a
  `StaffLink` with `buttonClass`, below). `LinkButton` is the one
  exception: a button that reads as a link, for a small step in a line of
  text that's easily undone (Remove, Undo).

### Buttons that wait

A button whose work waits on a server, another site or a big file made
in the browser shows it's working from the moment it's pressed until
its work is done or the next page comes. It greys at once, as a disabled
button does, and can't be pressed again. If its work takes more than a
moment, a spinner takes the place of its words, which keep their room, so
the button stays the same size. A button whose work is instant, such as
one that opens a menu, doesn't wait at all.

- **A form's submit button** is `SubmitButton`. It's pending while a
  Server Action runs, and for a form that posts to a URL (logging in or
  out), until the next page comes.
- **A menu's item that sends a form** is `MenuSubmit` (`ui/MenuSubmit`), with
  the same grey and spinner. The menu stays up until the form's work is done.
- **A button that does its work itself** (`onClick`) gives `Button` its
  `pending`, from its press until the work's done: Send test, Schedule,
  a download.
- **A button that leaves the page**, to another site (Google, Stripe) or
  through a full page load after saving (Change who), is pending from
  `useLeaving`. It stays pending until the next page comes, and is
  itself again if the browser's Back brings the page back. A link that
  does this is a `ButtonAnchor` with `pending`.
- **Links in the staff pages**, including the ones that look like
  buttons, show the thin line along the top of the page instead
  (`StaffLink`, and `data-pending` on anything else that waits for a
  page, such as Log out in the navigation). Nothing spins. Oxlint
  refuses `next/link` in the staff pages, and a plain `<a>` with
  `buttonClass` there.

A button with a look of its own (the donate page's) puts its words in
`ButtonInside` and greys itself while `aria-busy`.

### A choice that's worked out on the server

A choice among lozenges doesn't wait as a button does. The one pressed
shows as chosen at once (`useOptimistic`), and where a draft says Saved,
an amber "Calculating…" pulses until the server's answer is on the page
(`SaveState`'s `calculating`). Meanwhile what the answer decides is
faint, such as a count, a button that goes by it is off, and another
press does nothing. A broadcast's Consent does this: who it goes to is
counted again for each list (`BroadcastWriter`, `BroadcastConsent`).

### Deleting, pressed twice

Delete is a ghost button naming what it deletes ("Delete ask"). Pressed
once, it turns red and asks to be pressed again, and takes the focus;
pressed again, it deletes. It goes back to how it was after a few seconds,
or as soon as the focus leaves it, so a stray click deletes nothing
(`DeleteTwice`). There's no dialog.

That's the standard way to delete one thing whose deleting has no
consequence beyond its being gone: a draft, an ask nobody has answered,
a politician gone from Airtable whom nobody has written to.

Deleting that goes further is a page of its own, as erasing a supporter
is (`EraseForm`). The page says what will go. It has a box to tick before
the red button does anything, and a field for why, such as the request's
reference, which is kept in the audit log. Any feature that deletes a lot
at once, or deletes what other records depend on, works that way.

Delete is offered only when the thing can be deleted. While something
refers to it (an ask politicians have answered, a mailing that's been
sent), there's no button, and a `Hint` says why in its place.

## Links

- A link is in the accent (`styles/base.css`).
- A link set in text that should stand out from it is `.inline-link`,
  which is bold, and underlined under the mouse.
- A link out of the site opens in a new tab and sends no referrer:
  `target="_blank" rel="noreferrer"`. On public pages it has no icon or
  other mark. On staff pages it's `ui/ExternalLink`, with an arrow after its
  words (↗), as "→" marks a link within the staff pages. `ExternalLink` is
  for a link to another site. It isn't for a file of our own, or for a
  link inside a letter's preview, which shows the letter as it's sent.
  Links within the site, `mailto:` and `#anchor` links open in place.
  `tests/checks/new-tabs.test.ts` fails on a `target="_blank"` written
  anywhere else in the staff pages.

## Forms

Every field is the kit's, in `components/ui/` (`Field.tsx`, `Controls.tsx`
and `Form.tsx`, with a few controls only the staff pages have in their own
kit). `tests/checks/form-controls.test.ts` fails on an `<input>`,
`<select>` or `<textarea>` written anywhere else; the few exceptions are
listed there, with why. The gallery's forms page (`/gallery/forms`) shows
each one.

- **Focus**: every control and button has the same ring when it's focused
  from the keyboard, `--focus-ring`.
- **Errors**: a field that's wrong has `aria-invalid`, which gives it a
  danger-coloured border, and a `FieldError` under it. With
  `announce="alert"` it's read out, for a form that has just failed.
- **A staff form that's refused** says why in the same way, under the
  field it's about, or under the button of a form with no field: its
  `Refusal` (`ui/ResultForm` in the staff kit). That its thing has gone
  since the page loaded is said at the top of the page, as a red `Alert`,
  as the form has often gone too (`docs/code-rules.md`, "Errors").

## Density

The same components come at two densities. **Comfortable** is the public
site's. **Compact** is for screens of tables and filters that people work
through, which is the staff interface. It has shorter fields, as tall as
the small button so a row of filters lines up, smaller labels and table
text, and tight table cells and tags.

A container sets `data-density="compact"` on itself (`StaffPage` does), and
everything inside it is compact. The components need no prop.

Density changes only sizes and spacing, never colour, behaviour, the
focus ring or the look of an error. There are only the two densities. A
field's text stays 16px on a phone at either density, because otherwise
iOS Safari zooms the page when the field is focused. The tokens that
density sets are in `styles/tokens.css`, and the gallery's forms page
shows every field, table and tag at both.

## Cards and sections

A public page is a run of `Section` bands (`components/ui/Section.tsx`),
whose `tone` sets one off from the next. A page's top is `PageHero`, and
an introduction under it is `Foreword`. Words with an action beside them
inside a section are `Callout`. A page that ends by asking people to join
ends with `Closing`. A page of plain prose, a reading column wide, such as
the privacy policy, is `ProsePage`.

The public site's cards are in `components/ui/`, and an area's own cards
are built on the same look. All of them are white with the card border,
the card's corners and the slight shadow. A staff page's cards are a different component
(`Card` in `ui/Grid`, in "Surfaces", below).

## Parts with a look of their own

Some parts of the site have a look of their own. How the first two's
styles are organised is in `docs/briefings-and-marches.md` ("The weekly
briefings", "The march sign-up").

- **The weekly briefings** (`/campaigns/briefings`) follow their
  designer's A4 layout. Each is a white sheet on the page, with a masthead,
  then boxes ruled in a topic's colour with the heading on a tab, and
  charts of their own. The sizes are the design's, scaled so the text is
  16px, and the topic colours are the `--briefing-*` tokens.
- **The march sign-up** (`/demonstrations/march-against-ai-extinction-apr-27`,
  and the pages of past marches) uses the site's header, footer, type,
  colours and buttons, with three looks of its own, from the march's
  roll-up banner and flyers:
  - PauseAI's own orange, `--march-orange`, which is brighter than the
    site's. Text on it is dark, never white.
  - The banner's photo staircase, which is photos tinted orange climbing
    an orange band.
  - A marker pen (`Marker`), which draws an orange highlight behind a
    heading, or a hand-drawn underline or loop round a line that matters.
- **PauseCon's pages** share the march's frame, bands, type, orange
  button and hero.
- **The March for an AI Treaty's site** is the march's sections with the
  orange and the accent turned to its red (`--treaty-red`), beside its
  blue (`--treaty-blue`).
- **PauseFest's page** has its flyer's orange (`--fest-orange`) and its
  title in Montserrat.
- **Each organisation's staff pages** take its accent and its logo, and
  nothing else of its look: the design is the same for every organisation,
  on PauseAI UK's warm backgrounds. The accent is set for each
  organisation in `styles/tokens.css`, and the logo is its entry's
  `staffTitle` (`lib/organisations.ts`). So a component on the staff pages
  says "the accent" (`var(--accent)`), never the orange by its own name
  (`--pause-orange`), which is PauseAI UK's public pages'.

## Interface text

- **Sentence case** for labels, buttons and headings: "Your name", "Find my MP", "Send email". Not "Your Name" or "Find My MP". Proper nouns keep their capitals: "MP", "PauseAI", "Airtable".
- **Full stops** on messages that are sentences: errors, notices, hints and confirmations. "Please enter your name.", "Postcode not found."
- **No full stops** on labels, buttons, headings, or a word or two of status: "Your email", "Preview", "Sending".
- **No colon to set something up**: not "sends its own emails: mainly Critical Alerts…", but a plain sentence, "may email you Critical Alerts when something urgent happens, and other news now and then". The colon version reads as machine-written. A tag's colon before its why ("Not sent: no consent"; "Status colours", below) stays.
- **WhatsApp approves the template**: "the template is waiting for WhatsApp to approve it", "WhatsApp rejected the template", never "its words" or "these words", though the code calls a template's text its words.
- **Dates as people say them**, the way the organisation's country writes them (`localeOf()` in `lib/organisations.ts`): in the UK "23 Oct 2026", and with a time, "23 Oct 2026, 10:34"; in the US "Oct 23, 2026" and "Oct 23, 2026, 10:34 AM PT". Never "2026-10-23". A time says its zone where the country has more than one.
- **The organisation's time.** Every date and time on the staff pages, and in the emails staff get, is in the organisation's time zone, summer time included, through the functions in `lib/staff-time.ts`. So is the day anything is put under, counted as today, or dated. A time is never cut to its day in UTC (`toISOString().slice(0, 10)`, or `::date` in SQL). No staff code names a time zone or a locale: `tests/checks/organisation-times.test.ts` fails on one that does.
- **Dates in a download** are for a spreadsheet to read and sort. A CSV's times are "2026-10-23 10:34", in the organisation's time zone, or "2026-10-23" in a column the list shows as days. JSON has each in full, as ISO 8601.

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
all follow this, from one set of states (`docs/domain-concepts.md`, "How a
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
`lib/dashboard/dashboard.ts`): a tile saying 12 opens a list of 12. So a
tile counts what its list has a row for, with a person or a politician
counted once, and its link carries the window chosen. Every staff member
sees every tile the organisation has, as stats, whatever parts they can
open, so a tile's link may lead to a page they can't open, which says so.
A filter added only for a tile's link is hidden ("Filters", below). A bar by campaign has a part for every
campaign it counted, so its legend adds up to the number, the last few
together once there are more than its colours.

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
- A date never breaks across lines, nor a time with it. A column of
  dates is a short one. A date beside or under other words in a cell is
  a `When` (`ui/When`). The storyboard fails on a date on two lines
  (`docs/testing.md`, "The storyboard").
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
(`ui/SavedFilters`, and "Saved filters" in `docs/domain-concepts.md`), a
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
