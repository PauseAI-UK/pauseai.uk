# Conferences: what's left

Staff can make a conference, decide who gets a panel place or a bed, and see everyone who signed up. People can sign up for PauseCon UK 2027, and choose their nights once a bed is approved. `docs/concepts/events.md`, "Conferences", says how it works. This plan is what isn't built, and what has to be done by hand.

PauseCon is from 27 February to 2 March 2027. Its form closes on Friday 12 February, when a developer takes it down, as the site doesn't close it.

## Still to build

- **Confirming the hotel.** Staff write to everyone with an approved bed, giving the hotel's name and address. Each person presses a link in the message to say they'll be there. `conference_signups` has a column for when they did, `hotel_confirmed_at`, which nothing uses yet.
- **Choosing people by their bed.** The supporters list, and so a broadcast, gets three filters: whether someone's bed is waiting, approved or declined; approved, with no nights sent; and nights sent, with the hotel not confirmed. Until then staff can see these on the conference's page and in its download, but can't write to just those people.
- **Changing a sign-up.** Staff can change someone's nights, and write a note on their sign-up. The audit log records each change.
- **Deleting access needs.** They're health data, so they should go soon after the conference. Nothing deletes them yet.

Each gets a flow in the storyboard, with every email the site sends pictured.

## To do by hand

On Luma, for each of PauseCon's five events:

- Turn off "Send Automatic Reminders" (Blasts, System Messages, Event Reminders, Manage), as someone coming to all five would get ten. Staff send one event message before each day instead. The setting is only on Luma's website, not in its API.
- Make the event public when sign-ups open.

Also:

- Check the panel's event still requires approval.
- Check the lobby's event asks both questions the site keeps (`docs/concepts/events.md`, "The questions an event asks").
- Point pausecon.org at `/pausecon-uk-2027`. Whoever holds the domain does this.

## For the organisers to settle

- The venues. The page says "London." alone.
- The programme as a PDF. The page has no button for it.
- Monday's start. The page, the form and Luma say 10am, and the organisers' schedule says 9:30am.
- The form tells someone coming to the lobby that their address will prefill the letter to their MP. That needs the lobby's campaign (`plans/parliament-lobbying.md`).
- The photo over "Community and networking" is from PauseCon London 2025. Check it against that event's list of people who asked not to be pictured.

The organisers keep the words of the page and both forms in documents of their own, which aren't linked here as this repo is public. When one changes, ask the person you're working with for the latest version. These hold whatever the documents say: the line under the mobile number, the first line of the address for the lobby, the box to hear from us, the link to our own march page, and refusing under-18s the panel and a bed.
