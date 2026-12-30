# Reading replies with Claude Haiku

Unfinished: a first draft that needs work before anything is built. The
open questions are at the end, and what's stored is only a sketch.

## Why

Staff read every reply that comes in. They decide whether it needs
anything, and when a politician answers one of our asks, they set the
answer on the politician's page by hand. In November 2026 that was 169
replies to our letters and 92 emails in one-off threads with
politicians, besides replies to broadcasts and WhatsApp messages.

Two things go wrong:

- **Answers go unrecorded.** In 32 of 263 past letter threads, the
  politician gave an answer that nobody set. For example, one office
  wrote "David will be attending the event and is looking forward to
  speaking" about the Edinburgh conference.
- **Urgent messages wait with the rest.** An office offering a call
  "this morning between 11 and 1" sits in the same queue as
  out-of-office replies.

So Claude Haiku, the cheapest Claude model, would read each message as
it arrives. It would suggest the politician's answer, say whether
anyone is waiting on us, and flag what can't wait. Staff still see
everything. The site sorts it for them and fills in what's safe to.

## What staff will notice

| Where | Today | New |
| --- | --- | --- |
| A letter's reply, to check | It waits until someone reads it and sets the answer by hand | An answer the reply says outright is set, marked as Claude's, with the words it came from. Any other answer is suggested, with an Accept button. The letter's row says what's needed, such as "Asks for the briefing in large print" |
| Replies to check, on a mailing or campaign | Listed in the order they came | Those waiting on us come first, and urgent ones are marked |
| Out-of-office and "we'll get back to you" replies | They wait for staff like any other | They leave "to check" by themselves (Q3) |
| A politician's page | Answers come from staff or imports | Answers can also come from a reply, set by "Claude", with a link to the reply |
| Correspondence (one-off threads) | Nothing waits there | A politician's message that answers an ask, or that's waiting on us, waits on a new To check tab (Q5) |
| Something urgent | Seen when someone happens to read it | A notification, emailed at once to whoever watches it (Q4) |
| Replies to broadcasts, and the waiting room | Every message waits for staff | Reactions, thanks and "see you there" are marked as needing nothing (Q3), and questions come first |

## What Haiku is told

Each kind of message has its own short instructions, and Haiku answers
in a fixed shape. The site already does this for the press survey and
the waiting room (`lib/server/outside-services/anthropic.server.ts`).
These are the instructions as tested, in plain words.

### Replies to one of our letters

Haiku reads every reply on the letter so far, oldest first, so that a
later "happy to sign" overrides an earlier "we'll consider it". It's
told what the letter asked: to sign something, or to come to an event.
It gives:

- **The quote**: the words that decide the answer, copied exactly.
  Haiku gives this first and the answer second, which made its answers
  more accurate (below).
- **The answer**, which is where the politician stands now:
  - *Yes*: they signed or will sign, or they (or their staff) will come.
  - *No*: they won't. Politicians rarely say no outright, so these
    count as no: a reply that only sets out their own view or the
    government's; can't sign as a minister, whip or Speaker; diary
    full; only answers constituents.
  - *Other*: something in between. Yes on a condition, support without
    signing, sending someone else, or a meeting instead.
  - *None yet*: only automatic or holding replies so far, or a question
    back to us.
- **Outright or worked out**: whether the answer is in plain words
  ("happy to sign", "unable to attend") or Haiku worked it out.
- **A note** of at most ten words for beside the answer, such as "Can't
  sign as a minister" or "Sending a researcher".
- **Who it's waiting on**:
  - *Us* if the newest reply asks us something, asks for material,
    offers or asks for a meeting or call, or says something we
    should correct.
  - *Them* if they'll get back to us.
  - *Nobody* otherwise.
- **Urgent**, only when acting today matters:
  - a call or meeting at a set time soon;
  - an event within days that they're coming to or asking about;
  - a complaint, or a request to stop writing to them;
  - a mistake of ours, such as a wrong name, title or constituency.

  A yes or no by itself isn't urgent, because staff see it in the answer.
- **What to do**: one sentence for staff, when the reply is waiting on
  us or urgent.

### One-off threads with a politician

These get the same instructions, plus the list of asks that are still
open. Haiku says which ask the thread answers, if any. It also writes
a one-line summary for the thread's row on Correspondence.

A thread is read when a message comes from the politician's side,
which the politician book can tell (`lib/letters/book.server.ts`).
Sometimes a supporter emails their own MP with us copied in. That
thread isn't read until the MP answers, because in testing Haiku kept
calling the supporter's request urgent, whatever it was told.

### A supporter's message, by WhatsApp or email

This covers replies to broadcasts, and messages in the waiting room
after someone has been let in. Haiku gives:

- **What to do**:
  - *Stop*: they want no more messages, however they put it.
  - *Nothing*: a reaction, thanks, "see you there", "can't make it"
    with no question, or a postcode or email on its own.
  - *Reply*: they ask something, offer something we'd act on (to
    volunteer, organise, donate or speak), say something is wrong on
    our side, or seem confused about what the chat is.
- **Important**, only if a staff lead should know today:
  - an offer to organise, host or fund something;
  - a journalist, politician or organisation writing;
  - someone in distress;
  - a complaint.

## What testing found

Every test used real past messages from production, read without
changing anything. Haiku 5.5 ran at low effort, as the site uses it
now. The scripts and results are in `tmp/llm-triage/`, outside the repo.

### Answers to letters

There were 263 threads of replies to our letters in policy@ and
joseph@. This table compares Haiku's answer with the answer staff, or
Airtable before the site, recorded for each politician:

| Haiku said | Staff: yes | Staff: no | Staff: other | Nothing recorded |
| --- | --- | --- | --- | --- |
| Yes, outright | 44 | 0 | 0 | 3 |
| No, outright | 0 | 95 | 0 | 1 |
| Yes or no, worked out | 2 | 20 | 0 | 13 |
| Other | 4 | 4 | 1 | 15 |
| None yet | 2 | 3 | 3 | 20 |

- **Outright answers agreed with staff every time**, 139 out of 139.
- **Worked-out answers never contradicted staff**, but a person
  should confirm them.
- **"Other" differs most.** It's mostly politicians offering a meeting
  instead of signing. Staff recorded those as no; Haiku called them
  other (Q2).
- **Haiku is mostly consistent.** Asked twice, it gave the same answer
  for 252 of 263 threads. The 11 it changed are ones a person would
  hesitate over too.
- **Asking for the quote first helped.** It fixed one clear mistake,
  where "unable to attend" was read as yes. Five more threads then
  agreed with staff.

### Waiting on us, and urgent

After the newest reply, 59 of the 263 letter threads were waiting on
us, and 21 were urgent. Nearly every urgent one was right. They were
offers of a call that morning, a lunch at the Lords to confirm with a
pass at the gate, or a peer retiring who asked to come off our lists.

### One-off threads

There were 159 threads from the last 90 days, and 34 of them answered
an ask. Several were refusals of the Conference in Parliament
invitation that nobody recorded, so those politicians still show as
invited.

At first Haiku called 58 threads urgent, mostly supporters asking their
MP to meet them at the lobby day. Telling it the date, and that a
supporter's request to their own MP isn't ours, brought that down to
33. Reading only the politician's side, as described above, leaves the
ones that really were urgent.

### Supporters' messages

There were 86 WhatsApp replies to broadcasts and waiting room messages:

- **Stop**: Haiku found all 39 stop requests.
- **Reply**: Haiku said 9 of the other 47 needed a reply. Two of those
  went unanswered at the time, including a question about what time to
  arrive at a march.
- **Nothing**: Haiku said 38 needed nothing. Staff had answered 16 of
  them anyway, out of kindness: thanks and "see you there" (Q3).
- **Important**: Haiku flagged none.

### Cost

A letter thread is about 2,000 tokens in and 115 out, which is about
$0.0003 with Haiku. A month like November would cost under a dollar.

### Not tested

Two kinds of message weren't tested: MPs' replies to supporters'
letters, which come through the letters inbox, and email replies to
broadcasts. Their text is kept in Netlify Blobs, which can't be read
from here. They're the same kinds of message as the ones tested, so
the same instructions should work.

## What happens without anyone pressing anything

Only things that are safe to undo, and each is logged as Claude's:

- **An outright answer** is set on the politician's page, with
  `updated_by` `claude`, as imports set theirs (`airtable`,
  `parliament`), and the quote as its note. Staff can change it like
  any other answer. Haiku never replaces an answer a person set (Q1).
- **A worked-out answer, or "other"**, is only suggested. The letter
  shows it with the quote and an Accept button.
- **An automatic or holding reply** takes the letter off "to check".
- **Urgent** opens a notification for the watchers of the mailing,
  campaign or thread, emailed at once.

Haiku never writes to anyone outside PauseAI, and never writes a reply.

## What's stored

This is a sketch, to be settled (Q8) before any migration.

One new table, `reply_reads`, with a row for each time Haiku reads a
thread. Each row holds the newest message it read, what it said, and
which version of the instructions it had. The letter's row, its
suggested answer and the urgent notification all come from the newest
read of that thread, so nothing is stored twice. An answer set from a
read is an ordinary row in `ask_statuses`, which says which read it
came from.

## Personal data

Anthropic already reads the press survey's finds and replies in the
waiting room (`docs/data-protection.md`). This plan adds politicians'
replies, one-off threads and supporters' replies to broadcasts.
Politicians' replies and one-off threads can name constituents and
their addresses. So before anything is built:

- `docs/data-protection.md`'s row for Anthropic says what else it reads.
- The privacy policy's line about Anthropic says the same.
- Erasing a supporter deletes what Haiku said about their messages,
  with the messages.

## Open questions

Q1. Outright answers. Should Haiku set an answer the reply gives
outright, or only ever suggest one? It agreed with staff in 139 out of
139. I'd let it set them.

Q2. A meeting instead. When a politician offers to meet rather than
sign, is that "other", or no answer yet? Staff have recorded it as no.

Q3. Needing nothing. Should a message Haiku says needs nothing (an
automatic reply, a holding reply, a reaction or thanks) leave "to
check" by itself? Staff answered about half the thanks on WhatsApp
anyway. I'd do it only for automatic and holding replies to letters.

Q4. Urgent. Should an urgent message open a notification emailed at
once, or just go to the top of its page?

Q5. One-off threads to check. Correspondence has no "to check" today.
Should a politician's message that answers an ask, or that's waiting
on us, wait there?

Q6. Answers nobody recorded. Should Haiku read every past thread once,
and offer its 32 letter answers and the one-off refusals for staff to
accept?

Q7. Anything else. Is there anything else in these messages staff
would want flagged? For example, a politician mentioning a debate or a
bill.

Q8. What's stored. Is one table of reads, as sketched, the right shape?
