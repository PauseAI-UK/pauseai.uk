// A supporter's history, apart from the other steps for supporters
// (./supporter-steps.ts), as it needs the words of the staff pages and most
// flows that import those steps don't.
import type { Page } from "@playwright/test";
import { supportersCopy } from "@/app/(staff)/staff/_components/supporters/copy";

/** Opens a supporter's history, folded at the foot of their page. */
export async function openHistory(page: Page) {
  const title = supportersCopy.supporters.detail.activityTitle;
  await page.locator("summary", { has: page.getByRole("heading", { name: title }) }).click();
}
