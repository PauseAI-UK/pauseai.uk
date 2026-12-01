// The notification strips at the top of a staff page (NotificationStrips),
// as a flow reads them.
import type { Locator, Page } from "@playwright/test";
import { expect } from "./fixtures";
import { emailCopy } from "@/app/(staff)/staff/_components/email/copy";

const copy = emailCopy.notificationStrips;

/**
 * Every strip on the page, others' opened with Show first: what's nobody's
 * else is the admins', so to anyone else it's folded away, as it is for
 * someone covering for them.
 */
export async function everyStrip(page: Page): Promise<Locator> {
  const yours = page.getByRole("list", { name: copy.label });
  const folded = page.locator("details:not([open]) > summary").filter({ hasText: copy.others.show });
  await expect(yours.or(folded).first()).toBeVisible();
  if (await folded.count()) await folded.click();
  return yours.or(page.getByRole("list", { name: copy.others.label })).getByRole("listitem");
}
