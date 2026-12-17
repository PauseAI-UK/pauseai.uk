# Pause superintelligence campaign

Supporters email their MP to say we need a pause on superintelligence.
This PR puts its page at `/campaigns/pause-superintelligence` only, out
of the menu and with `/campaigns` still going to Regulate AI developers
now, so it can be tried first; a later change makes it the default.
The aim is as many letters as possible before MPs come back from their
Christmas holidays, and a second send of each letter at 8am on Tuesday
5 January 2027, the first day they're back. After sending, the
thank-you page asks the supporter to come and lobby their MP at PauseCon
on 2 March 2027.

The page looks like the other campaigns' pages, with the same four steps
(find your MP, write, check, thank you). Its words come from staff; until
then it has placeholders (⁂).

## What people will notice

| Where | Today | New |
| --- | --- | --- |
| The campaign's page | Not there | Its words, and the form for name, address and postcode, as the other campaigns have |
| Check your letter | The letter, the consent box and Send email | Also a choice: send now and again at 8am on Tuesday 5 January, which is picked, or just now. It's offered until the end of Monday 4 January |
| Thank you | The letter's sent, and events near them | Also "Your second email is scheduled for 8am on Tuesday 5 January", with Cancel the second email. Below it, a box asking them to lobby their MP at PauseCon on 2 March, linking to its sign-up |
| The MP's inbox on 5 January | Nothing | A reply in the first letter's thread, "Re: " its subject, opening with a line staff wrote ("I wrote to you before Christmas and am writing again."), with the first letter quoted below. The supporter gets a copy in their copy's thread, as a reply to all would look. It goes whether or not the MP has replied, so staff word the opening line to suit both |
| A campaign's staff page | Its letter's versions and the replies | A Second send box, for any campaign, in the code or made by staff: the day and time, the opening line, and how many are scheduled, sent and cancelled |

## The second send

It's a feature of campaigns: staff give a campaign a day and time and
an opening line, and every letter written before that day whose sender
kept the choice is sent again then. The `send-mailings` job, which runs
every quarter hour, sends those due, through the same queue as the
first letters, with the same handling of Gmail's limits, bounces and
sends that broke off.

The letters inbox sends at most 1,800 emails a day
(`GMAIL_DAILY_LIMIT`), and a second send is two, to the MP and the
supporter's copy, so about 900 go on the Tuesday. Any more go the next
morning, as letters over the limit do now, so with 2,000 letters the
last go on the Thursday.

Cancelling is on the thank-you page only, by a key the writer's browser
holds. Someone who closes it and changes their mind asks us, and staff
cancel it from the letter's page.

## The tables

No new tables. Two gain columns:

| Table | Today | After |
| --- | --- | --- |
| `campaigns` | slug, title, ask, url, who made it | Also `second_send_at` and `second_send_opening`, both set or neither |
| `letters_from_supporters` | campaign, subject, draft, and `copy_state` for the supporter's copy | Also `second_send`: empty if it wasn't offered, else declined, wanted or cancelled, then sending, sent or uncertain as the first send is; `second_copy_state` for the supporter's copy of it, as `copy_state` is the first's; and `writer_key`, which the thank-you page cancels by |

What became of each second send is in the letter's history
(`letter_events`), as the first send's is, with new statuses for it
sent and its copy sent; and its emails are in `email_sends` with two
new purposes, `second-send` and `second-send-copy`.

The new campaign is a row of `campaigns` in the migration, like the
other campaigns in the code, with its slug `pause-superintelligence`,
which never changes once letters are written. It names no ask, like the
bill's campaign, so it's offered for every MP.

## Personal data

The second-send choice is about the letter, and goes with it. The
writer key names no one.
