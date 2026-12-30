// The notification strips at the top of a staff page (NotificationStrips),
// as a flow reads them.
import type { Locator, Page } from "@playwright/test";
import { expect } from "./fixtures";
import { notificationsCopy } from "@/app/(staff)/staff/_components/notifications/copy";

const copy = notificationsCopy.strips;

/**
 * Every strip on the page, others' opened with Show first: what's someone
 * else's, such as the admin's, on All for every part of the site, is folded
 * away for anyone else.
 */
export async function everyStrip(page: Page): Promise<Locator> {
  const yours = page.getByRole("list", { name: copy.label });
  const folded = page.locator("details:not([open]) > summary").filter({ hasText: copy.others.show });
  await expect(yours.or(folded).first()).toBeVisible();
  if (await folded.count()) await folded.click();
  return yours.or(page.getByRole("list", { name: copy.others.label })).getByRole("listitem");
}
