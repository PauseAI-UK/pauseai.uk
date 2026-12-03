import { revalidatePath } from "next/cache";

/**
 * After a staff Server Action changes something: every staff page drawn
 * again, the sidebar too, whose counts of what waits on each page a change
 * anywhere may move, and which the signed-in layout draws
 * (app/(staff)/staff/(signed-in)/layout.tsx), above any one page's; and `publicPages`, the
 * public site's pages that show what changed. It's how every staff action
 * refreshes pages (tests/checks/staff-refresh.test.ts): a refresh of a page
 * under /staff alone would leave the sidebar's counts as they were.
 */
export function refreshStaff(...publicPages: string[]): void {
  revalidatePath("/staff", "layout");
  for (const page of publicPages) revalidatePath(page);
}
