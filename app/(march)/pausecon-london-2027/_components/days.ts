// PauseCon London 2027's five days, as its page names them in the strip
// under the opening and down the programme: when each is, and what. `day`
// is the form's name for it.
import type { PauseConDay } from "@/lib/conferences/pausecon-london-2027";
import { pauseConSignupCopy } from "@/lib/content/pausecon-signup";

/** Each event's name, which the form's tick boxes have too. */
const { saturday, sunday, panel, monday, lobby } = pauseConSignupCopy.events.day;

export const PAUSECON_PROGRAMME: readonly { day: PauseConDay; when: string; what: string }[] = [
  { day: "saturday", when: "Saturday 27 February", what: saturday.name },
  { day: "sunday", when: "Sunday 28 February", what: sunday.name },
  { day: "panel", when: "Sunday 28 February, evening", what: panel.name },
  { day: "monday", when: "Monday 1 March", what: monday.name },
  { day: "lobby", when: "Tuesday 2 March, 11am to 5pm", what: lobby.name },
];
