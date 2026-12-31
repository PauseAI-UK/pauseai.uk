import { staffHref } from "@/lib/staff-links";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import { oversightCopy } from "@/lib/oversight/copy";
import { sql } from "../build";
import { EVERYTHING, logIn } from "./login-steps";
import { BASE, EARLY_PRESS, expect, expectConsole, PLAIN_GROUP, story, test } from "./fixtures";
import { hydrated, openBubble, openGroup, press } from "./settle";
import type { Section } from "./report/frames";
import { addRowTo } from "./rows";

export const section: Section = { name: "The storyboard's own checks", part: "Tools and checks", order: 25 };

// What the storyboard fails a flow on, as it happens in the browser
// (tests/storyboard/fixtures.ts, watchConsole): each check here does the
// wrong thing on purpose, and sees the flow's console problems say so, and
// does it the right way, and sees nothing said. They have no frames, and run
// on the desktop alone, as the checks are the same on a phone.

const copy = oversightCopy.changes;

/** `text` in a regular expression as itself. */
const literally = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));

test(
  "A group in a menu opened without openGroup",
  { tag: "@desktop-only" },
  async ({ page, flowDatabase, consoleProblems }) => {
    story("A group opened with openGroup says nothing; one pressed open says it should have been.");
    // Someone who did something, so the list has groups for who and what as well as when.
    addRowTo(flowDatabase, "audit_log", {
      actor: "jo.example@pauseai.uk",
      action: "save filter",
      details: { id: 1, list: "events" },
      at: sql("now() - interval '2 days'"),
    });
    await logIn(page, flowDatabase, EVERYTHING);
    await page.goto(`${BASE}${staffHref.auditLog}`);
    const menu = await openBubble(page.getByRole("button", { name: staffVocabulary.filters.add }));
    await openGroup(menu.locator("summary", { hasText: new RegExp(`^${copy.actor}$`) }));
    await expect(menu.locator("details[open]")).toHaveCount(1);
    expect(consoleProblems.filter((problem) => problem.includes(PLAIN_GROUP))).toEqual([]);

    expectConsole(literally(PLAIN_GROUP));
    await menu.locator("summary", { hasText: new RegExp(`^${copy.at}$`) }).click();
    await expect
      .poll(() => consoleProblems.filter((problem) => problem.includes(PLAIN_GROUP)))
      .toEqual([`[error] ${PLAIN_GROUP} "${copy.at}"`]);
  },
);

test("A press before React took the button over", { tag: "@desktop-only" }, async ({ page, consoleProblems }) => {
  story("A button pressed while the page's scripts are held back says so; pressed once they've run, nothing.");
  let release = () => {};
  const held = new Promise<void>((done) => (release = done));
  await page.route(/\/_next\/static\/chunks\/.*\.js/, async (route) => {
    await held;
    await route.continue();
  });
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  const qr = page.getByRole("button", { name: "Show QR code larger" });

  expectConsole(literally(EARLY_PRESS));
  await qr.click();
  await expect
    .poll(() => consoleProblems.filter((problem) => problem.includes(EARLY_PRESS)))
    .toEqual([`[error] ${EARLY_PRESS} button "Show QR code larger" on /`]);

  release();
  await hydrated(page);
  await press(page.getByRole("button", { name: "Show QR code larger" }));
  await expect(page.getByRole("button", { name: "Close" })).toBeVisible();
  expect(consoleProblems.filter((problem) => problem.includes(EARLY_PRESS))).toHaveLength(1);
});
