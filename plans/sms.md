# Texts by SMS

March to Freeze AI will text its supporters by SMS. PauseAI UK's texts stay on WhatsApp. March to Freeze AI sends no texts today, though its sign-up form already has a tick for them.

It's done in two steps, each one or more pull requests. First the code stops taking a text to mean WhatsApp. Then SMS is added.

## Texts through a provider

In `lib/broadcasts/` today, a text broadcast always means WhatsApp. The code changes so that a text is sent through one of several providers. WhatsApp and SMS are each one provider.

- A provider sends a message, reads a reply, records that someone has stopped, and says what a phone number can receive.
- Code that doesn't depend on the provider is written once: who a broadcast is for, consent, scheduling, replies and staff's answers.
- Code that only one provider needs stays with that provider. For WhatsApp that's templates and their approval. For SMS it's message length and STOP keywords.

## Step 1. Text providers

WhatsApp becomes one provider ("Texts"), and PauseAI UK's texts work as before. These things, written for WhatsApp in the UK, change with it:

- WhatsApp's keys move into `organisation_keys`. Today there's one number and one community link.
- A text broadcast's cost is shown in pounds, from Meta's price list in pounds.
- In the US a mobile can't be told from a landline by its number, so the provider's refusal is what marks a number as unable to get texts.
- A phone number's link on a supporter's page opens WhatsApp. It opens the organisation's provider.

## Step 2. SMS

SMS is added as a second provider, for March to Freeze AI.

SMS does less than WhatsApp, so the writer shows only what the organisation's provider can do. This is from general knowledge of US SMS, to confirm with the service chosen.

- **The same:** words with merge fields, links in the words, a second version for those who meet a condition, replies and staff's answers.
- **Different:** a picture goes as MMS, which costs more. A text is charged by its length. There's no approval of each text, as the number's registration covers it. Replying STOP must work, and the site records it.
- **Not there:** buttons, a map at the top, read ticks, emoji reactions, the waiting room and community link.

Before it starts:

- A service chosen to send SMS.
- The sending number registered with the US carriers. The SMS service submits the registration, with what the texts are for, sample messages and how people opt in. It can take from days to a few weeks, and has a one-off fee and a monthly one.
- Ban RSI's legal name and US tax number, as March to Freeze AI's fiscal sponsor, for the registration. The tax number isn't kept in the code.
- March to Freeze AI's privacy policy (marchtofreeze.ai/privacy) checked against what the registration asks of one.
- The states' own rules on texts checked, such as hours when they can't be sent. Those hours go by the time where the person is, so a text's time is worked out from the person's state.

## Personal data

A text in the US needs a tick for texts alone, with the carriers' wording, which the sign-up form has (`lib/content/safeai-us/march.tsx`).

Step 2 adds the SMS service, which gets supporters' numbers and the texts, to `docs/data-protection.md` and the privacy policy, and says what erasing a supporter does to what it holds.
