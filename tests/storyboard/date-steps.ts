import { localeOf, PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import type { Locator } from "@playwright/test";
import { longDay } from "@/lib/calendar-days";
import { DATE_PICKER_WORDS } from "@/lib/content/date-picker";

/** The day (yyyy-mm-dd) a calendar's day button is for, from its name: "Friday 6 November 2026", maybe ", Today" after. */
function dayOf(name: string): string {
  const [, day, month, year] = /^\w+ (\d+) (\w+) (\d{4})/.exec(name)!;
  return new Date(`${day} ${month} ${year} 12:00 UTC`).toISOString().slice(0, 10);
}

/**
 * Chooses `day` with the date picker whose button is `picker`: opens it,
 * moves a few weeks at a time towards the day, earlier or later, until it's
 * in view, and clicks it.
 */
export async function chooseDay(picker: Locator, day: string): Promise<void> {
  await picker.click();
  const calendar = picker.page().getByRole("dialog");
  const target = calendar.getByRole("button", {
    name: new RegExp(`^${longDay(day, localeOf(PAUSEAI_UK_ORGANISATION))}`),
  });
  const first = calendar.getByRole("grid").getByRole("button").first();
  while (!(await target.isVisible())) {
    const shown = dayOf((await first.getAttribute("aria-label"))!);
    const way = day < shown ? DATE_PICKER_WORDS.earlier : DATE_PICKER_WORDS.later;
    await calendar.getByRole("button", { name: way }).click();
  }
  await target.click();
}
