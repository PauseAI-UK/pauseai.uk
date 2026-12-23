# Broadcasts and WhatsApp

How we write to many supporters at once, by email or WhatsApp, and how
someone joins our WhatsApp community. Who may be written to is in
`docs/concepts/consent.md`.

## Broadcasts to supporters

A broadcast is an email or a text to many supporters at once, and each
supporter's copy of it is a message (`broadcast_messages`). A broadcast is a
row of `mailings` with the audience `supporters`. To staff it's apart from a
mailing: Broadcasts are at `/staff/supporters/broadcasts`, under
Supporters, and mailings to politicians are under Politicians, so the
mailings' pages and actions leave broadcasts out. One job, `send-mailings`,
sends both. How a run of it sends a broadcast, when it waits, rests and
stops, is in the comments of `lib/broadcasts/sending.server.ts`, and the
rules the pages share with it are in `lib/broadcasts/broadcasts.ts`.

- **Channel and list.** A broadcast has one channel, email or text, and the
  list it goes under, which together are its Consent (`broadcastTerms` in
  `lib/broadcasts/broadcasts.ts`; the lists are in `docs/concepts/consent.md`,
  "Whether we'd contact someone"). It goes to those who answered yes to any of
  the list's topics by that channel. "Not sure" isn't enough.

- **Who.** A broadcast goes to those the supporters list's filter finds. The
  filter is kept as its URL parameters, and there are no ticks. Scheduling
  doesn't fix who a broadcast goes to. Sending finds them when it starts:
  those the filter finds whom `contact_permissions` says yes for
  (`lib/broadcasts/recipients.server.ts`). Each person gets one copy, at
  the newest of their addresses or numbers that said yes.

- **An event message** is a broadcast under no consent (`mailings.to_going`;
  `toGoing` in `lib/broadcasts/broadcasts.ts`). It goes to everyone going to
  the events its Event filter names, whatever lists they're on and whatever
  they've opted out of. It can, because it's only about those events and so
  isn't marketing.

  Its foot has no unsubscribe link. It names the events the person is going
  to, each with its page on Luma, and cancelling there stops the messages, as
  it does Luma's own event emails. It still has the header that a mail app's
  own Unsubscribe button uses. That button stops PauseAI UK Updates, and event
  messages keep coming.

- **A rolling broadcast** keeps adding people (`lib/broadcasts/rolling.ts`):
  it goes to each person so many days after something they did. Someone
  with a copy, whatever became of it, never gets another, so a second
  reminder is a second broadcast with more days.

- **Fields and parts.** First name and Name have a fallback, so every reader
  can be given them. A broadcast can be scheduled though some recipients lack
  a name, which a mailing to politicians can't. The reader's MP's name and
  constituency, and the link to write to that MP in each campaign, have no
  fallback. So those can be used only where every reader has an MP
  (`docs/concepts/letters.md`, "Who a part is for").

  The link opens the campaign's form with their name, the postcode that places
  them and the first line of their address filled in, each if known
  (`lib/broadcasts/write-links.server.ts`). The first line is the latest they
  gave with that postcode, on a form or to an event on Luma. One given with
  another postcode is taken to be an address they've left.

- **A text's words** are its WhatsApp template's: the broadcast has none of
  its own, and points at its template (`whatsapp_templates`). A template is
  what staff name and pick. It has one variant, for everyone; or, with a
  condition, a variant for those who meet it and a default one for
  everyone else (`whatsapp_template_variants`). A variant is what WhatsApp
  has and approves. Two templates can share a variant, and words an
  approved variant has are that variant, so they never go for approval
  twice. Every text has the same footer (`TEMPLATE_FOOTER`), so any
  template can go under any topics. A text can be scheduled before
  WhatsApp has approved its words, and goes once they're approved. Once
  approved, WhatsApp can pause or disable a template for its quality,
  which stops every text on it
  (`lib/broadcasts/whatsapp-templates.server.ts`).

- **What sends it.** An email is always from `hello@pauseai.uk`
  (`BROADCAST_SENDER`), where its replies are read. It goes by Postmark's
  broadcast stream, apart from the site's transactional mail, unless its
  writer chooses `hello@`'s own Gmail (`mailings.provider`). Postmark doesn't
  manage unsubscribes for us. Each copy's own link and headers, and the check
  before each send, do all of it. Gmail sends up to the account's daily limit
  (`GMAIL_DAILY_LIMIT`), which leaves room under Google's for answers to
  replies, and the rest go over the following days.

  A text goes by WhatsApp's Cloud API
  (`lib/server/outside-services/whatsapp.server.ts`), from our number, on
  the live site alone. Texts go to as many people a day as Meta's
  messaging limit for our business allows. Meta doesn't say how much of
  the limit is used, so the site counts those it texted in the last day,
  as nothing else sends from our number.

- **Nothing goes unchecked.** Just before each copy goes, the site looks up
  the person's answer again, and skips the copy, saying why, if it's now no.
  It also asks CiviCRM's `checkSuppression`, which drops anyone PauseAI
  mustn't bulk email or text (`docs/concepts/consent.md`, "Opt-outs"). A broadcast
  waits while no CiviCRM pull has completed for a day, or CiviCRM doesn't
  answer its check, and goes by itself when it can. An event message doesn't
  wait for CiviCRM or ask it who has stopped.

- **When it can't all go.** A copy whose send broke off with no answer is
  never sent again, as it may have gone. A broadcast whose copies keep
  failing rests and then stops, so whatever fails every copy fails a few
  people, not everyone (`FAILURES_TO_STOP`). A limit or an outage that
  passes by itself never counts toward that. A broadcast keeps trying to
  reach those it hasn't until its finish, which staff choose
  (`FINISH_CHOICES`). The shortest, half a day, is under the day WhatsApp
  holds a text back, so a text that mustn't arrive late never does. One
  that stops tells its watchers why and how many it didn't reach, and
  Resume sending sets it going again.

- **What the channels report.** Postmark can take a copy and then say nothing
  more of it for hours. Such a copy, or one soft-bounced, is delayed
  (`docs/concepts/letters.md`, "How a copy went"), and doesn't stop the
  broadcast: it's sent once every copy has gone to its channel, as stopping
  can't help those Postmark already has. Gmail says nothing of what arrives,
  so a delay notice it sends back is only in the copy's history, never delayed
  or an error, as the copy may have arrived since. A spam complaint is an
  opt-out of every bulk email. A broadcast whose provider can't send now, as a
  Gmail no longer connected, waits, and its page says why.

  Which provider sends a broadcast, and what each does, is in
  `lib/providers.ts` and `lib/broadcasts/providers.server.ts`.

  WhatsApp reports by its webhook, `/api/whatsapp`
  (`lib/broadcasts/whatsapp-webhooks.server.ts`), and each report is applied
  once, however often it's sent. A message to us that says "stop" or
  "unsubscribe" is a stop of the topics its text went under. One answering no
  text of ours becomes a chat in the waiting room ("The waiting room", below).
  When WhatsApp can't deliver to a number, its error doesn't say whether that
  will last, so texts skip the number only for a while
  (`lib/broadcasts/unreachable.server.ts`). A refusal it reports by the
  webhook does what the same refusal does when its send says it
  (`applyRefusal`).

- **Replies and answers** (`lib/broadcasts/replies.server.ts`,
  `lib/broadcasts/answers.server.ts`). A person's reply waits for staff,
  who answer it, record it as an opt-out or say there's nothing to do; an
  automatic one never waits. An answer to an email goes by Gmail from the
  mailbox the reply came to, and is transactional, as it answers what the
  person wrote. An answer to a text goes by WhatsApp, as words of our own,
  which WhatsApp takes only within a day of the person's message. So a
  broadcast's replies waiting are emailed to staff when the first waits.
  An answer whose send broke off with no answer may have gone, so it's
  kept as sending, and Send doesn't send it again.

## The waiting room

Asking to join our WhatsApp community is a chat with our WhatsApp number.
`/whatsapp`, which every button for the community leads to, shows Turnstile;
past it, the server answers with a `wa.me` link that opens a chat with our
number, a message asking to join typed in it, ending with the code of the
button they came by in brackets: "… I'd like to join (parents)". Our number
is in no page, so a bot reading the site doesn't find it.

The webhook (`lib/broadcasts/whatsapp-webhooks.server.ts`) gives the waiting
room (`lib/broadcasts/waiting-room.server.ts`) every message from someone in
it, unless it quotes a broadcast's message; and, from a number not in it,
one asking to join. From a number we've sent a broadcast, only the
button's own message, its code in brackets at its end, will do, as their
"join" may be a reply to the broadcast, which goes to its replies.
Anything else that answers no text of ours is a stray message, kept in the
waiting room too, for staff to answer there.

Someone in it (`waiting_room`, one row per number) is in one of five states:

- **asked**: welcomed by our number, which asked why they're interested,
  and for their postcode and email if they like. They wrote first, so we
  can answer in words of our own for a day, with no template. A message
  that's only the button's words is the button pressed again, not a reply
  (`onlyTheButtons`).
- **held**: their reply went to the check, which held it, or couldn't be
  asked, or there was no community link to send. Staff decide on the
  waiting room page, under Supporters.
- **let-in**: their reply passed the check (Claude Haiku, leniently: any
  sincere reason passes, an empty one, an advert or gibberish is held;
  `lib/broadcasts/waiting-room-check.server.ts`), or staff let them in.
  They become a form entry (`whatsapp-join`), so a supporter, and are sent
  the community's link, and nothing more. If WhatsApp won't take it, as
  it's over a day since they last wrote, asking to join again sends it.
- **dismissed**: by staff, for good. Their messages are kept, unanswered,
  and reach neither the check nor staff.
- **stray**: a number not in the waiting room wrote to ours without
  answering a text or asking to join. Its messages wait for staff, with no
  check.

Only those waiting for staff are counted: those held, and those let in or
stray whose newest message came after our newest and after they were last
answered. Staff can reply to anyone only while WhatsApp takes our words,
within a day of their newest message.

Each reply, Nothing to do, letting in and dismissing by staff is logged in
the audit log, which links to the waiting room opened on the person's row.

Every message both ways is kept (`waiting_room_messages`), and ours says
who sent it (`sent_by`): a staff member, or Sent automatically for the
site's own. Someone let in who replied has their reply, in their own
words, shown on their supporter page as the oldest of their notes, read
from the chat. It isn't a note anyone wrote, so it can't be changed, and
isn't kept twice.

The community's link is the newest staff set on the waiting room page
(`waiting_room_links`). They reset it in WhatsApp when there's reason to,
such as the link seen in public, and paste the new one.

Joining is a yes to the newsletter by text, as the page and our first
message say; and by email, for an email they give in the chat, which our
first message asks for to tell them of chances to contact their MP.
Erasing a supporter removes their place in the waiting room and its chat;
asking again starts afresh.
