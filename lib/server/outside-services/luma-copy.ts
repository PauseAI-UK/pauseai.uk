// The problems of the Luma bindings (./luma-public.server.ts, ./luma-calendar.server.ts,
// ./luma-guests.server.ts).
// Its feature is "server", as lib/server/copy.ts's is, so each code starts "server.".
// No job reports these: each is kept as an error (lib/oversight/errors-seen.server.ts), on the errors page and
// emailed to staff. Each says what the person saw, if anything.
import { defineProblems } from "@/lib/problems";

export const lumaProblems = defineProblems("server", {
  // A flyering tracker or the march's sign-up count shows no number.
  lumaGuestsDown: "Luma couldn't be asked about an event's guests",
  // A page that lists events shows none.
  lumaEventsDown: "Luma couldn't be asked for the events, so the page shows none",
  // A public page that shows Luma's events or a march's count leaves them out.
  lumaKeyUnreadable: "The organisation's pasted Luma key can't be decrypted, so its pages show nothing from Luma",
  // Someone a form, a paper sign-up upload or the Luma import asked Luma to register, and it errored. Their details are
  // kept, and the Luma import tries again while the event is still to come.
  lumaRefusedGuest: "Luma wouldn't register someone who signed up",
  // Staff pressed Approve or Decline for someone's place at an event. They're told it failed, and the place still waits.
  lumaRefusedDecision: "Luma wouldn't take a decision on a guest's place",
});
