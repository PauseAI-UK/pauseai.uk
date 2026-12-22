import { page, type Locator } from "vitest/browser";
import { longDay, today } from "@/lib/calendar-days";
import { DATE_PICKER_WORDS } from "@/lib/content/date-picker";
import { DEFAULT_ORGANISATION } from "@/lib/organisations";

/**
 * Chooses `day` with the date picker `button` opens, moving on a few weeks at
 * a time until it's in view. The picker opens on today, so a day before it
 * fails at once, rather than moving on until the test times out.
 */
export async function chooseDay(button: Locator, day: string) {
  const now = today(DEFAULT_ORGANISATION.timeZone);
  if (day < now) throw new Error(`chooseDay() moves only later, and ${day} is before today, ${now}`);
  await button.click();
  const calendar = page.getByRole("dialog");
  const target = calendar.getByRole("button", { name: new RegExp(`^${longDay(day, "en-GB")}`) });
  while (!target.query()) await calendar.getByRole("button", { name: DATE_PICKER_WORDS.later }).click();
  await target.click();
}
