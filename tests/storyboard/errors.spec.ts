import { staffHref } from "@/lib/staff-links";
import { ALLIANCE_HOST } from "@/lib/site-hosts";
import { copy } from "@/lib/content/pauseai-uk/email-your-mp";
import { inView, press } from "./settle";
import { errorPageCopy } from "@/lib/content/error-page";
import { spamCheckCopy } from "@/lib/content/spam-check";
import { failService } from "@/lib/server/fixtures/failing-services";
import { runSql } from "@/scripts/fresh-database.mjs";
import { sql } from "../build";
import { FAILING_DIR } from "../checkout.mjs";
import { fillLetter, lookUpTestMp } from "./letter-steps";
import { settled } from "./loading-steps";
import { addStaffAccount, EVERYTHING, logIn, logInAsStaff, staffEmail } from "./login-steps";
import { addStaffAccountAt, addSupportersAt, putOnAllAt } from "./organisation-steps";
import { newestEmail } from "./outbox-steps";
import { ADMIN, sentTo } from "./staff-inboxes";
import { fakeTurnstile } from "./turnstile-steps";
import { emailFrame } from "./email-frame";
import { addressOf, BASE, expect, expectConsole, frame, madeUpAddress, story, test } from "./fixtures";
import type { Section } from "./report/frames";
import { addRowsTo } from "./rows";
import { shellCopy } from "@/app/(staff)/staff/_components/shell/copy";
import { turnstileProblems } from "@/lib/server/outside-services/turnstile-copy";
import { oversightCopy } from "@/lib/oversight/copy";
import { ALLIANCE_ORGANISATION } from "@/lib/organisations";

export const section: Section = { name: "Errors", part: "Staff pages", order: 135 };

// What happens when something goes wrong outside an import: what the person
// sees, the email to the admins, and the admins' list of errors.
// The flows on both viewports share the outbox, and an error's email is the
// same on each, so a flow reads its error's row from its own database to
// know its email has gone.

const errors = oversightCopy.errorsSeen;
const alliance = ALLIANCE_ORGANISATION;

/**
 * The email with this subject to `to`, once it's there: to the admin unless
 * given, as the admin is on All for technical things.
 */
async function notified(subject: string, to = ADMIN) {
  const sent = () => newestEmail((email) => sentTo(email, to) && email.Subject === subject);
  await expect.poll(sent).toBeTruthy();
  return sent()!;
}

/** The flow's error of a kind: how often it's happened, and whether an email was due for it. */
function kept(database: string, kind: string): { count: number; alerted: boolean } | undefined {
  const [row] = runSql(
    database,
    `SELECT count || ' ' || (alerted_at IS NOT NULL) FROM errors_seen WHERE kind = '${kind}' AND key NOT LIKE 'seed-%'`,
  );
  if (!row) return undefined;
  const [count, alerted] = row.split(" ");
  return { count: Number(count), alerted: alerted === "true" };
}

test("A staff page breaks", async ({ page, flowDatabase }) => {
  story(
    "A bug stops a politician's page from loading: here, a table it reads has gone. Staff see a page saying so in its place, beside the menu, which still works.",
  );
  await logIn(page, flowDatabase, EVERYTHING);
  runSql(flowDatabase, "ALTER TABLE notes RENAME TO notes_gone");
  // The page's 500, and React saying a Server Component threw (#441).
  expectConsole(/500 \(Internal Server Error\)|Minified React error #441/);
  await page.goto(`${BASE}${staffHref.politician(1)}`);
  await expect(page.getByRole("heading", { level: 1, name: shellCopy.error.title })).toBeVisible();
  await settled(page);
  await frame(page, "The page in place of the politician's");

  story(
    "The admin is emailed, as they're on All for technical things and it's an error that hasn't been seen before. The email gives the error without its numbers and names, and a link to it.",
  );
  const words = "relation <text> does not exist";
  const email = await notified(errors.notification.server.title("pauseai.uk", words));
  expect(email.TextBody).toContain(`${errors.kinds.render} /staff/politicians/people/[id]`);
  await emailFrame(page, email, "The email to the admins");

  story("They press Try again, and it fails again. That's counted, and no second email goes.");
  await page.getByRole("button", { name: shellCopy.error.retry }).click();
  await expect.poll(() => kept(flowDatabase, "render")).toEqual({ count: 2, alerted: true });
  expect((await notified(errors.notification.server.title("pauseai.uk", words))).MessageId).toBe(email.MessageId);

  story(
    "An admin opens Errors. The error is first, as it's the one seen most recently, and the menu counts it beside Errors till it's marked done.",
  );
  await page.goto(`${BASE}${staffHref.errors}`);
  await expect(page.getByRole("heading", { level: 1, name: shellCopy.nav.parts["admin/errors"] })).toBeVisible();
  await settled(page);
  const row = page.getByRole("row").filter({ hasText: words });
  await expect(row.getByRole("cell").last()).toHaveText("2");
  await frame(page, "The errors");

  // Not pictured: a stack trace names the build's files, which change with every build.
  story("Its own page has the latest as it was thrown, with its stack trace.");
  await row.getByRole("link", { name: words }).click();
  await expect(page.getByRole("heading", { level: 1, name: words })).toBeVisible();
  await expect(page.getByText('relation "notes" does not exist', { exact: true })).toBeVisible();
  // The stack starts with the error's class, whose name the build minifies.
  await expect(page.getByText(/^\w+: relation "notes" does not exist\n\s+at /)).toBeVisible();
});

test("A staff page breaks at March to Freeze AI", async ({ page, flowDatabase }) => {
  story(
    "Someone who works at March to Freeze AI, and is on All for its Errors, opens Dana's page there. A bug stops it from loading: here, a table it reads has gone. They see a page saying so in its place.",
  );
  addSupportersAt(flowDatabase, alliance, [{ first: "Dana", last: "Treaty", email: "dana.alliance@example.com" }]);
  addStaffAccountAt(flowDatabase, alliance, staffEmail(), ["supporters", "admin"]);
  putOnAllAt(flowDatabase, alliance, staffEmail(), ["admin/errors"]);
  await logInAsStaff(page, addressOf(alliance), staffEmail(), staffHref.supporters);
  const dana = await page.getByRole("link", { name: "Dana Treaty" }).getAttribute("href");
  runSql(flowDatabase, "ALTER TABLE notes RENAME TO notes_gone");
  // The page's 500, and React saying a Server Component threw (#441).
  expectConsole(/500 \(Internal Server Error\)|Minified React error #441/);
  await page.goto(`${addressOf(alliance)}${dana}`);
  await expect(page.getByRole("heading", { level: 1, name: shellCopy.error.title })).toBeVisible();
  await settled(page);
  await frame(page, "The page in place of Dana's");

  story(
    "They're emailed, as the error is March to Freeze AI's. The email names its address, and links to the error there.",
  );
  const words = "relation <text> does not exist";
  const email = await notified(errors.notification.server.title(ALLIANCE_HOST, words), staffEmail());
  expect(email.TextBody).toContain(`${errors.kinds.render} /staff/supporters/people/[id]`);
  await emailFrame(page, email, "The email to them");

  story("They open March to Freeze AI's Errors, and it's there.");
  // Counted twice, as the page's title and the page itself each read the table.
  await expect.poll(() => kept(flowDatabase, "render")).toEqual({ count: 2, alerted: true });
  await page.goto(`${addressOf(alliance)}${staffHref.errors}`);
  await expect(page.getByRole("row").filter({ hasText: words })).toBeVisible();
  await settled(page);
  await frame(page, "March to Freeze AI's errors");

  story("They work at PauseAI UK too. Its Errors hasn't got it, and its admin wasn't emailed.");
  addStaffAccount(flowDatabase, staffEmail(), EVERYTHING);
  await logInAsStaff(page, BASE, staffEmail(), staffHref.errors);
  await expect(page.getByRole("heading", { level: 1, name: shellCopy.nav.parts["admin/errors"] })).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: words })).toHaveCount(0);
  expect(newestEmail((sent) => sentTo(sent, ADMIN) && sent.Subject === email.Subject)).toBeUndefined();
  await settled(page);
  await frame(page, "PauseAI UK's errors, without it");
});

test("A page breaks in someone's browser", async ({ page, flowDatabase }) => {
  story(
    "A bug in a page's own script loses a visitor the page, after it has loaded. They see a page saying so in its place, between the site's header and footer, and their browser tells the site.",
  );
  await page.goto(`${BASE}/broken`);
  expectConsole(/Asked to break, while rendering/);
  await page.getByRole("button", { name: "Break while rendering" }).click();
  await expect(page.getByRole("heading", { level: 1, name: errorPageCopy.title })).toBeVisible();
  await frame(page, "The page in place of the one that broke");

  story("The admins are emailed. The email says which page, but quotes nothing of the error, as anyone can post one.");
  const email = await notified(errors.notification.browser.title("pauseai.uk", "/broken"));
  expect(email.TextBody).toContain(`${errors.kinds["browser-page"]} /broken`);
  expect(email.TextBody).not.toContain("Asked to break");
  await emailFrame(page, email, "The email to the admins");

  story(
    "Another bug throws from a button's click. The page stays as it was, so nobody is emailed, but the error is kept.",
  );
  await page.goto(`${BASE}/broken`);
  expectConsole(/Asked to break, from a click/);
  await page.getByRole("button", { name: "Break from a click" }).click();
  await expect.poll(() => kept(flowDatabase, "browser-other")).toEqual({ count: 1, alerted: false });

  story("An admin sees both on Errors, each with the page it was on.");
  await logIn(page, flowDatabase, EVERYTHING);
  await page.goto(`${BASE}${staffHref.errors}`);
  const lost = page.getByRole("row").filter({ hasText: "Asked to break, while rendering, on try <n>" });
  await expect(lost).toContainText(errors.kinds["browser-page"]);
  await expect(page.getByRole("row").filter({ hasText: "Asked to break, from a click, on try <n>" })).toBeVisible();
  await frame(page, "The errors");
});

test("An error marked done", async ({ page, flowDatabase }) => {
  story(
    "Last week the spam check couldn't be reached, and a script in someone's browser threw, which an admin has since marked done.",
  );
  addRowsTo(
    flowDatabase,
    "errors_seen",
    {
      key: "flow-problem",
      kind: "problem",
      route: "",
      name: "",
      words: "Turnstile couldn't be reached",
      latest_words: "Turnstile couldn't be reached: fetch failed (connect ETIMEDOUT 192.0.2.7:443)",
      first_seen: sql("now() - interval '6 days'"),
      last_seen: sql("now() - interval '5 days'"),
      count: 7,
      done_at: null,
      done_by: null,
    },
    {
      key: "flow-browser",
      kind: "browser-other",
      route: "/",
      words: "ResizeObserver loop completed with undelivered notifications.",
      latest_words: "ResizeObserver loop completed with undelivered notifications.",
      first_seen: sql("now() - interval '20 days'"),
      last_seen: sql("now() - interval '4 days'"),
      count: 31,
      done_at: sql("now() - interval '3 days'"),
      done_by: "jane.smith@pauseai.uk",
    },
  );

  story("An admin opens Errors. The spam check's is to do; the other is under Done.");
  await logIn(page, flowDatabase, EVERYTHING);
  await page.goto(`${BASE}${staffHref.errors}`);
  await settled(page);
  const words = "Turnstile couldn't be reached";
  await frame(page, "The errors to do");

  story("They open one that's been fixed. Its page has a button to mark it done.");
  await page.getByRole("link", { name: words }).click();
  await expect(page.getByRole("heading", { level: 1, name: words })).toBeVisible();
  await frame(page, "The error's own page");

  story("They mark it done, and are taken back to the errors to do, ready for the next. It's gone from there.");
  await page.getByRole("button", { name: errors.one.markDone }).click();
  await expect(page).toHaveURL(`${BASE}${staffHref.errors}`);
  await expect(page.getByRole("link", { name: words })).toHaveCount(0);
  await settled(page);
  await frame(page, "Back at the errors to do");

  story("It's under Done, with the one marked done before.");
  await page.getByRole("link", { name: errors.tabs.done }).click();
  await expect(page.getByRole("link", { name: words })).toBeVisible();
  await settled(page);
  await frame(page, "The errors done");

  story("Its page says who marked it done, and when, with a button to put it back.");
  await page.getByRole("link", { name: words }).click();
  await expect(page.getByRole("button", { name: errors.one.undo })).toBeVisible();
  await frame(page, "Marked done");
});

test("An error done happens again", async ({ page, flowDatabase }) => {
  story("A button on a page throws when it's clicked. The page carries on, and the error is kept.");
  await page.goto(`${BASE}/broken`);
  expectConsole(/Asked to break, from a click/);
  await page.getByRole("button", { name: "Break from a click" }).click();
  await expect.poll(() => kept(flowDatabase, "browser-other")).toEqual({ count: 1, alerted: false });

  story("An admin marks it done, thinking it fixed.");
  await logIn(page, flowDatabase, EVERYTHING);
  await page.goto(`${BASE}${staffHref.errors}`);
  const words = "Asked to break, from a click, on try <n>";
  await page.getByRole("link", { name: words }).click();
  await press(page.getByRole("button", { name: errors.one.markDone }));
  // Marking it done saves it, then goes back to the errors to do, so the error that follows comes after.
  await expect(page).toHaveURL(`${BASE}${staffHref.errors}`);
  await expect(page.getByRole("link", { name: words })).toHaveCount(0);

  story("Someone clicks the button again, and it throws again. The error is back with those to do, counted twice.");
  await page.goto(`${BASE}/broken`);
  await page.getByRole("button", { name: "Break from a click" }).click();
  await expect.poll(() => kept(flowDatabase, "browser-other")).toEqual({ count: 2, alerted: false });
  await page.goto(`${BASE}${staffHref.errors}`);
  const row = page.getByRole("row").filter({ hasText: words });
  await expect(row.getByRole("cell").last()).toHaveText("2");
  await settled(page);
  await frame(page, "The errors to do");
});

test("The spam check can't be reached", async ({ page, flowDatabase }) => {
  story(
    "Cloudflare's spam check is down when Jane sends her letter. She's told so, and her letter doesn't go. Nothing was thrown, but the failure is kept as an error.",
  );
  failService(flowDatabase, "challenges.cloudflare.com", FAILING_DIR);
  await fakeTurnstile(page);
  await lookUpTestMp(page, BASE);
  await fillLetter(page, madeUpAddress("Jane Smith", 44));
  await page.getByRole("button", { name: copy.preview.send }).click();
  await inView(page.getByText(spamCheckCopy.refused["spam-unreachable"]));
  await frame(page, "What Jane is told");

  story("The admins are emailed about it, once.");
  const words = turnstileProblems.turnstileDown().what;
  const email = await notified(errors.notification.server.title("pauseai.uk", words));
  await emailFrame(page, email, "The email to the admins");

  story("An admin opens it from Errors: what went wrong in our words, then the error behind it.");
  await logIn(page, flowDatabase, EVERYTHING);
  await page.goto(`${BASE}${staffHref.errors}`);
  await page.getByRole("link", { name: words }).click();
  await expect(page.getByRole("heading", { level: 1, name: words })).toBeVisible();
  await expect(page.getByText(errors.one.noStack)).toBeVisible();
  await frame(page, "The error's own page");
});
