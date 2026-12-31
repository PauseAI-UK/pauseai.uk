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

- **A text's words** are its WhatsApp template's (`whatsapp_templates`), which
  staff name and pick. A template has one variant, for everyone, or a second
  for those who meet a condition. WhatsApp approves each variant's words. A
  text can be scheduled before that, and goes once they're approved. WhatsApp
  can later pause or disable a template for its quality, which stops every
  text on it (`lib/broadcasts/whatsapp-templates.server.ts`).

- **What sends it** (`lib/providers.ts`,
  `lib/broadcasts/providers.server.ts`). An email goes from the
  organisation's `hello@`, where its replies are read, by Postmark, or by
  that mailbox's own Gmail if its writer chooses. Gmail sends up to a daily
  limit and the rest over the following days. A text goes by WhatsApp's Cloud
  API, from our number, on the live site alone, to as many people a day as
  Meta allows us.

- **Nothing goes unchecked.** Just before each copy goes, the site looks up
  the person's answer again, and skips the copy, saying why, if it's now no.
  It also asks CiviCRM's `checkSuppression`, which drops anyone PauseAI
  mustn't bulk email or text (`docs/concepts/consent.md`, "Opt-outs"). A broadcast
  waits while no CiviCRM pull has completed for a day, or CiviCRM doesn't
  answer its check, and goes by itself when it can. An event message doesn't
  wait for CiviCRM or ask it who has stopped.

- **When it can't all go.** A copy whose send broke off with no answer is
  never sent again, as it may have gone. A broadcast whose copies keep
  failing stops, so whatever fails every copy fails a few people, not
  everyone (`FAILURES_TO_STOP`). It keeps trying to reach those it hasn't
  until its finish, which staff choose (`FINISH_CHOICES`). One that stops
  tells its watchers why, and Resume sending sets it going again.

- **What the channels report.** Postmark and WhatsApp say what became of each
  copy ("How a copy went" in `docs/concepts/letters.md`). Gmail says nothing
  of what arrives. Marking an email as spam opts the person out of every bulk
  email. A message to us that says "stop" opts them out of the topics its
  text went under (`lib/broadcasts/text-reports.server.ts`, which files what
  every text provider reports). A number WhatsApp can't deliver to is skipped
  only for a while, as its error doesn't say whether it will last
  (`lib/broadcasts/unreachable.server.ts`).

- **Replies and answers** (`lib/broadcasts/replies.server.ts`,
  `lib/broadcasts/answers.server.ts`). A person's reply waits for staff, who
  answer it, record it as an opt-out or say there's nothing to do. An answer
  goes back the way the reply came. WhatsApp takes our own words only within
  a day of the person's message, so staff are emailed as soon as the first
  reply waits.

## The waiting room

Asking to join our WhatsApp community is a chat with our WhatsApp number.
`/whatsapp`, which every button for the community leads to, shows Turnstile;
past it, the server answers with a `wa.me` link that opens a chat with our
number, a message asking to join typed in it, ending with the code of the
button they came by in brackets: "… I'd like to join (parents)". Our number
is in no page, so a bot reading the site doesn't find it.

Any other message to our number that answers no text of ours is kept here
too, for staff to answer (`lib/broadcasts/waiting-room.server.ts`).

Someone in it (`waiting_room`, one row per number) is in one of five states:

- **asked**: welcomed by our number, which asked why they're interested,
  and for their postcode and email if they like.
- **held**: their reply went to the check, which held it or couldn't be
  asked. Staff decide on the waiting room page, under Supporters.
- **let-in**: their reply passed the check, or staff let them in. The check
  is Claude Haiku, and lenient: any sincere reason passes, and an empty one,
  an advert or gibberish is held. They become a form entry
  (`whatsapp-join`), so a supporter, and are sent the community's link.
- **dismissed**: by staff, for good. Their messages are kept, unanswered,
  and reach neither the check nor staff.
- **stray**: a number not in the waiting room wrote to ours without
  answering a text or asking to join. Its messages wait for staff, with no
  check.

Staff can reply to anyone only within a day of their newest message, and our
number can send the community's link only then too. After that, a button in
Approve's place opens a chat with them in the staff member's own WhatsApp, the
message with the link typed, and approves them. The site doesn't see what's
sent, only who opened the chat and when (`messaged_by`, `messaged_at`).

Every message both ways is kept (`waiting_room_messages`). What someone let in
wrote shows on their supporter page as the oldest of their notes. It isn't a
note anyone wrote, so it can't be changed.

The community's link is the newest staff set on the waiting room page
(`waiting_room_links`). They reset it in WhatsApp when there's reason to,
such as the link seen in public, and paste the new one.

Joining is a yes to the newsletter by text, as the page and our first
message say; and by email, for an email they give in the chat, which our
first message asks for to tell them of chances to contact their MP.
Erasing a supporter removes their place in the waiting room and its chat;
asking again starts afresh.
