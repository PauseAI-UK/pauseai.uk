import type { Locator } from "@playwright/test";
import { longDay } from "@/lib/calendar-days";
import { DATE_PICKER_WORDS } from "@/lib/content/date-picker";

/**
 * Chooses `day` with the date picker whose button is `picker`: opens it,
 * moves on a few weeks at a time until the day is in view, and clicks it.
 */
export async function chooseDay(picker: Locator, day: string): Promise<void> {
  await picker.click();
  const calendar = picker.page().getByRole("dialog");
  const target = calendar.getByRole("button", { name: new RegExp(`^${longDay(day)}`) });
  while (!(await target.isVisible())) await calendar.getByRole("button", { name: DATE_PICKER_WORDS.later }).click();
  await target.click();
}
