# Style guide

How the site looks, and where that lives in the code. How the staff pages
are laid out is in `docs/staff-pages.md`.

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
pages that box is a strip, with no border (`docs/staff-pages.md`, "Strips, not alerts").
A state never has a thick edge on one side, which bends into a wedge on a
rounded corner.

Only the current state is tinted. A history of past events is plain, so
the one thing in colour is the thing that's true. A past run in a job's
log has only a dot of its colour before how it ended (`docs/staff-pages.md`,
"A job's log").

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
(`Card` in `ui/Grid`, in `docs/staff-pages.md`, "Surfaces").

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
- **No colon to set something up**: not "sends its own emails: mainly Critical Alerts…", but a plain sentence, "may email you Critical Alerts when something urgent happens, and other news now and then". The colon version reads as machine-written. A tag's colon before its why ("Not sent: no consent"; `docs/staff-pages.md`, "Status colours") stays.
- **WhatsApp approves the template**: "the template is waiting for WhatsApp to approve it", "WhatsApp rejected the template", never "its words" or "these words", though the code calls a template's text its words.
- **Dates as people say them**, the way the organisation's country writes them (`localeOf()` in `lib/organisations.ts`): in the UK "23 Oct 2026", and with a time, "23 Oct 2026, 10:34"; in the US "Oct 23, 2026" and "Oct 23, 2026, 10:34 AM PT". Never "2026-10-23". A time says its zone where the country has more than one.
- **The organisation's time.** Every date and time on the staff pages, and in the emails staff get, is in the organisation's time zone, summer time included, through the functions in `lib/staff-time.ts`. So is the day anything is put under, counted as today, or dated. A time is never cut to its day in UTC (`toISOString().slice(0, 10)`, or `::date` in SQL). No staff code names a time zone or a locale: `tests/checks/organisation-times.test.ts` fails on one that does.
- **Dates in a download** are for a spreadsheet to read and sort. A CSV's times are "2026-10-23 10:34", in the organisation's time zone, or "2026-10-23" in a column the list shows as days. JSON has each in full, as ISO 8601.
