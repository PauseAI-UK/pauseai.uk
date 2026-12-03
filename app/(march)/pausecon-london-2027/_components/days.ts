// PauseCon London 2027's five days, as its page names them in the strip
// under the opening and down the programme: when each is, and what. `day`
// is the form's name for it, for the strip's link to the form with that
// day ticked.
import type { PauseConDay } from "@/lib/conferences/pausecon-london-2027";

export const PAUSECON_PROGRAMME: readonly { day: PauseConDay; when: string; what: string }[] = [
  { day: "saturday", when: "Saturday 27 February", what: "Training and canvassing" },
  { day: "sunday", when: "Sunday 28 February", what: "Talks and workshops" },
  { day: "panel", when: "Sunday 28 February, evening", what: "Headline panel" },
  { day: "monday", when: "Monday 1 March", what: "Talks and poster competition" },
  { day: "lobby", when: "Tuesday 2 March, 11am to 5pm", what: "Lobby of Parliament" },
];
