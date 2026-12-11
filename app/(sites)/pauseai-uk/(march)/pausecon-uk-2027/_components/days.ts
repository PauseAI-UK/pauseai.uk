// PauseCon UK 2027's five events, as its page names them in the strip
// under the opening and down the programme: when each is, and what. `day`
// is the form's name for it. And the days by date, as the form and the page
// after it set them out.
import type { PauseConDay } from "@/lib/conferences/pausecon-uk-2027";
import { pauseConSignupCopy } from "@/lib/content/pauseai-uk/pausecon-signup";

/** Each event's name, which the form's tick boxes have too. */
const { saturday, sunday, panel, monday, lobby } = pauseConSignupCopy.events.day;

export const PAUSECON_PROGRAMME: readonly { day: PauseConDay; when: string; what: string }[] = [
  { day: "saturday", when: "Saturday 27 February", what: saturday.name },
  { day: "sunday", when: "Sunday 28 February", what: sunday.name },
  { day: "panel", when: "Sunday 28 February, evening", what: panel.name },
  { day: "monday", when: "Monday 1 March", what: monday.name },
  { day: "lobby", when: "Tuesday 2 March, 11am to 5pm", what: lobby.name },
];

/**
 * `items`, each about a day (`dayOf`), by the date they're on, in the order
 * given, so two on one date, as Sunday's day and its evening panel are, sit
 * together.
 */
export function byDate<T>(items: readonly T[], dayOf: (item: T) => PauseConDay): { when: string; items: T[] }[] {
  return items.reduce<{ when: string; items: T[] }[]>((dates, item) => {
    const { when } = pauseConSignupCopy.events.day[dayOf(item)];
    const last = dates.at(-1);
    if (last?.when === when) last.items.push(item);
    else dates.push({ when, items: [item] });
    return dates;
  }, []);
}
