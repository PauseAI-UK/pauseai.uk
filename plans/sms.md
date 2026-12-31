# Texts by SMS

March to Freeze AI will text its supporters by SMS. It sends no texts today, though its sign-up form already has a tick for them. PauseAI UK's texts stay on WhatsApp.

It's done in two steps, each one or more pull requests. Step 1 changes nothing anyone sees on PauseAI UK's pages, except where a message fails. Step 2 adds SMS.

## Where things stand

The site sends messages on two channels, email and text, each through one of its providers:

| Channel | Providers today | After step 2 |
| --- | --- | --- |
| Email | Postmark, Gmail | the same |
| Text | WhatsApp | WhatsApp, SMS |

Broadcast copies already go through their provider, by one contract every provider meets in full (`PROVIDERS` in `lib/providers.ts`, `COPY_PROVIDERS` in `lib/broadcasts/providers.server.ts`). Leaving out any part of a provider's entry is a type error. Everything else about texts still assumes WhatsApp:

- staff replies to a text, the answer to someone who texts STOP, and the waiting room's messages call WhatsApp directly;
- every new text broadcast is WhatsApp's (`FIRST_PROVIDER`);
- WhatsApp's keys come from Netlify's environment, so only PauseAI UK has any;
- a text broadcast's cost is in pounds, from Meta's price list;
- a phone number on a supporter's page links to a WhatsApp chat;
- what WhatsApp says later of a message, delivered, read or failed, is kept only for broadcast copies and staff replies ("What became of each message", below).

## How far the change goes

The contract is built for the two text providers we'll have, WhatsApp and SMS, and nothing is built for a third that may come. A later provider is a change to code, which is cheap. What's stored is the exception, because old rows don't have what new code expects, so the little a later provider would need stored is kept from the start.

- **Built:** everything WhatsApp and SMS both do, every feature in which they differ, and what each message went as.
- **Not built:** buttons for SMS, a shared model of buttons or cards, and more than one text provider for an organisation.

The test of it: adding SMS in step 2 touches only SMS's own module, its entry in the list of providers, and the writer's plain mode. If it needs changes through replies, stops or the Thread page, step 1 did too little. If step 1 has code only a later provider would use, it did too much.

## Step 1. Nothing assumes WhatsApp

The contract widens to cover everything about texts, and WhatsApp moves behind it, so in step 2 anything SMS doesn't yet provide is a compile error. PauseAI UK's texts work as they do now.

It's two pull requests:

1. **Everything but where WhatsApp's keys are read from**: the send log ("What became of each message"), the contract (each organisation's text provider, every text through it, and what the writer offers), the renames ("What else changes"), and a place for WhatsApp's key on the Keys page. One migration.
2. **WhatsApp's keys read from `organisation_keys`**. PauseAI UK's key is pasted into its Keys page between the two, and deleted from Netlify once texts are seen working.

Each organisation's entry in `lib/organisations.ts` names its text provider: `texts: "whatsapp"` for PauseAI UK, and `texts: "sms"` for March to Freeze AI from step 2. An organisation without one sends no texts. A new text broadcast uses that provider.

### What every text provider does

WhatsApp's column is what the site does today. SMS's is the market leader's service, as the service isn't chosen yet.

| What it does | WhatsApp | SMS |
| --- | --- | --- |
| Gets a text ready to send | sends its template to Meta for approval and waits. Meta can later pause or disable a template for poor quality | nothing: the number's registration covers every text, so it's ready at once |
| Sends a text to one person | the approved template, with their merge fields | the words they get, with their merge fields. With a picture, it goes as MMS |
| Says how to stop | the template's footer, which says to reply "stop" | "Reply STOP to opt out" added to the words |
| Reports what became of a text | sent, delivered, read or failed, by its webhook | sent, delivered or failed, by the service's webhook. There's no read receipt |
| Reads a reply | words, a photo's caption, that a voice note came, or an emoji reaction | words, and an MMS picture's caption |
| Records a stop | a reply asking to stop, the person turning off "Offers and announcements", or Meta refusing because they did | STOP, UNSUBSCRIBE, CANCEL and the carriers' other keywords. START resumes |
| Marks a number it can't reach | a number not on WhatsApp, for two months, then tried again | a landline or dead number, once the service refuses it |
| Says whether a number can get texts | a mobile, as the phone number library sees it for the country | the same, except in the US, where a mobile can't be told from a landline, so any number is tried |
| Sends staff's answer to a reply | only within 24 hours of the person's last message. Staff can also react with an emoji | at any time, outside the states' quiet hours |
| Limits a day's sending | Meta's daily limit on our number | what the registration allows |
| Works out a broadcast's cost | a price for each text, by country, from Meta's price list, in the organisation's currency | a price for each part of a text (160 plain characters, or 70 with an emoji or accent), or one price for an MMS of up to 1,600 characters, about 2½ times a one-part SMS |
| Keys | in `organisation_keys`, as `whatsapp` | in `organisation_keys`, as the service's name |

### What the writer offers

A broadcast's writer asks the provider which features it has, and shows only those:

| Feature | WhatsApp | SMS |
| --- | --- | --- |
| Words with merge fields | yes | yes |
| Who gets which words | a second version, approved separately, for people who meet one condition | "Only for" and "Except" parts, as in an email, with any number of conditions |
| A picture at the top | yes | yes, as MMS |
| A map at the top | yes | no: a place is a link in the words |
| A card for the first link | WhatsApp makes one | the phone may make one. The writer doesn't show it |
| Buttons | yes | no |
| A length limit | WhatsApp's limit on a template | the count of parts, for the longest version anyone gets |
| Read ticks on the Thread page | yes | no |
| Emoji reactions | yes | no |

Each feature is a field in the provider's entry, so the writer has no `if` for SMS. The tests check every provider against every feature, so a provider that leaves one out fails them. A copy's ticks come from what was reported of its send (`lib/broadcasts/receipts.ts`), so a copy reported read shows read, whichever provider sent it.

### The waiting room

The waiting room stays WhatsApp's alone: only an organisation whose texts go by WhatsApp can have it, as it sends a WhatsApp community's link. It sends through the contract like every other text, naming WhatsApp as its provider: finding our number and sending its messages and staff's answers go through WhatsApp's entry, so each is kept in the send log and nothing in it calls WhatsApp itself. Its community link, its public page and `waiting_room_links` are WhatsApp's too, and the contract has nothing about them.

### What else changes

- WhatsApp's keys move into `organisation_keys`, which holds each organisation's keys to other services.
- A text broadcast's cost comes from the provider, in the organisation's currency.
- A phone number on a supporter's page links to a chat by the organisation's provider.
- `whatsapp_unreachable` becomes `unreachable_numbers`, with the provider that couldn't reach each one.
- An opt-out's source `whatsapp` becomes the provider's name, and a copy's skip reason `not-on-whatsapp` becomes `unreachable`.
- `whatsapp_erased` stays as it is: it holds erased people back from a WhatsApp community's upload, which is WhatsApp's alone.

### What became of each message

A provider accepts a message when we send it, and says later, by its webhook, whether it was delivered, read or failed. WhatsApp fails a message to a number it can't reach, for example, after accepting it.

What staff see:

| | Today | After step 1 |
| --- | --- | --- |
| A waiting-room message WhatsApp fails | shows as sent | says "Not delivered". If it was the community's link, the row offers "Message from your WhatsApp", as it does once the day is up |
| A staff reply to a text that fails | shows as failed, and the text waits for staff again | the same |
| A broadcast's copies | delivered, read and failed, counted on its page | the same |
| Admin's Sent emails | every email the site sent | "Sent messages": every email and text. Its Provider filter (Postmark, Gmail, WhatsApp) picks either. What it was for, Outcome and the search work for both. A text has no subject or Links |
| Health's "WhatsApp sending" | counts broadcast copies delivered | "Text sending": counts every text delivered, so failing replies or waiting-room messages show too |

Every email the site sends has a row in `email_sends`, with the provider's ID for it. Texts have no such row. A broadcast copy, a staff reply and a waiting-room message each keep WhatsApp's ID themselves, and the answer to STOP keeps it only where it's kept as the answer to a broadcast's reply. So when WhatsApp reports on a message, the webhook looks among broadcast copies, then staff replies, and drops the report if the message is neither. That's why a failed waiting-room message still shows as sent.

So the send log is split in two tables. `sends` has a row for each message the site sends, by email or text, with what every message has. `email_sends` keeps only what an email has besides, a row for each send that's an email:

| `sends`: every message | `email_sends`: emails alone |
| --- | --- |
| when, what it was for, provider, what it went as, from, to, the provider's ID, outcome, the broadcast copy it was | Message-ID header, Gmail thread, subject, the staff account that sent it, the letter to an MP it was, whether it was imported from Gmail |

- **From and to** are an email address for an email, and a phone number in international form for a text, as broadcast copies keep them today. From is our address or number: each organisation will have its own WhatsApp number, and SMS may use several.
- **What it went as** is `email`, `whatsapp`, `sms` or `mms`. SMS and MMS are priced differently, so a broadcast's cost needs it. RCS, if it comes, is one more value.

Texts have no columns of their own. What's WhatsApp's alone is kept on the message, not its send: a broadcast's template, a reaction's emoji.

Some rows of `sends`:

| id | at | purpose | provider | went as | from | to | provider's ID | outcome |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 51 | 21 Dec, 22:25 | waiting-room | whatsapp | whatsapp | +447700900999 | +447700900123 | wamid.HBg… | sent |
| 52 | 21 Dec, 22:30 | broadcast | postmark | email | hello@pauseai.uk | jane.smith@example.com | 7d1c… | sent |
| 53 | 3 Mar, 10:00 | broadcast | sms | mms | +15550100 | +15550123 | SM8a… | sent |

What the provider says of a send later is a row in `send_events`, which takes over the delivery events in today's `broadcast_message_events`:

| send | at | kind | details |
| --- | --- | --- | --- |
| 51 | 21 Dec, 22:26 | failed | WhatsApp's 131026: can't be delivered |
| 52 | 21 Dec, 22:30 | delivered | |

- A broadcast copy, a staff reply and a waiting-room message each point at their send, and keep no provider's ID themselves. Today an email copy keeps Postmark's ID twice, on the copy and in `email_sends`.
- `broadcast_message_events` keeps only what's about the copy itself: that someone replied to it, or opted out from it.
- Not stored: whether a copy was delivered. It's worked out from its send's events.

Past texts move into `sends`, as each message's WhatsApp ID moves to its send, with what WhatsApp reported of them, so Sent messages lists them:

| Past texts | On Sent messages |
| --- | --- |
| Broadcast copies | yes, with delivered, read and failed |
| Staff replies and emoji reactions | yes, with what was reported of them |
| Answers to STOP | yes, where kept: as the answer to a broadcast's reply |
| Waiting-room messages | yes, all as sent, as their failures were never kept |
| Erased people's copies | yes, without their number, which erasure deleted |

One function files every report, whichever provider it's from, by the provider's ID. What a failure does depends on what the message was for, and each purpose must say, so a new one can't leave it out: a broadcast copy counts as failed, a staff reply puts the text back for staff, and a waiting-room message shows it wasn't delivered. No code outside the providers calls WhatsApp, Postmark or Gmail, and a check in `tests/checks/` keeps it so.

## Step 2. SMS

SMS is added as the second text provider, and March to Freeze AI's, as the two tables in step 1 say.

The provider's name is chosen with the service, as its name or `sms`. A migration adds it to every check that lists the providers (`mailings`, `sends`, `unreachable_numbers`, and an opt-out's source), with `sms` and `mms` as what a send went as. A WhatsApp text has a template, and an SMS a body.

A WhatsApp text's words are its template's (`whatsapp_templates`, and its versions in `whatsapp_template_variants`), kept with Meta's approval of each version. That stays as it is, and stays WhatsApp's alone. An SMS keeps its words in the broadcast, in `mailings.body`, as an email does: the same document, with "Only for" and "Except" parts (`onlyFor` in `lib/mailings/doc.ts`). Who meets each condition is worked out when the copies are made, and each copy keeps what its reader met, as an email's does. The writer edits it in a plain mode of the email's editor: words, line breaks, merge fields and "Only for" parts, without bold, headings or links behind words. A picture staff attach is kept in `text_pictures`, as WhatsApp's are, and makes the text an MMS.

Before it starts:

- A service chosen to send SMS.
- The chosen service asked whether March to Freeze AI's texts count as political under the US carriers' rules, as they ask people to press for a freeze on AI. That can change the registration's use case and what it needs.
- The sending number registered with the US carriers. The SMS service submits the registration, with what the texts are for, sample messages, how people opt in and the reply to STOP. It can take from days to a few weeks, and has a one-off fee and a monthly one.
- Ban RSI's legal name and US tax number, as March to Freeze AI's fiscal sponsor, for the registration. The tax number isn't kept in the code.
- March to Freeze AI's privacy policy (marchtofreeze.ai/privacy) checked against what the registration asks of one.
- The states' rules on texts checked, such as hours when they can't be sent. Those hours go by the time where the person is, worked out from their state.

## RCS, later

RCS is texting with a verified sender name, full-quality pictures, buttons and read ticks. It reaches most US phones, Android and iPhone, and a phone without it gets the same text as SMS or MMS. The market leader sends RCS and SMS through the same API at the same prices, choosing for each phone. It isn't in either step:

- **Its approval is slow and uncertain.** Google verifies the brand, and each US carrier reviews the sender by hand: what makes a text go out, a script of a conversation, and how STOP works. It takes 2 to 6 weeks or more, costs a few hundred dollars once and a little each year, and isn't guaranteed.
- **It needs a website's terms of service as well as a privacy policy.**
- **Nothing waits on it.** Without it, everyone gets SMS or MMS.

Once March to Freeze AI's texts work, it can apply. Its plain texts then go as RCS to phones that take it, as one more value of what a message went as. Buttons are a piece of work of their own, designed from WhatsApp's and RCS's together.

## Personal data

Step 1: `sends` holds the addresses of every message, as `email_sends` does for emails, so its line in `docs/data-protection.md` widens to texts, and erasing someone deletes their sends and what was reported of them.

Step 2: a text in the US needs a tick for texts alone, with the carriers' wording, which the sign-up form has (`lib/content/freeze-signups.ts`). The SMS service, which gets supporters' numbers and the texts, is added to `docs/data-protection.md` and the privacy policy, with what erasing a supporter does to what it holds.
