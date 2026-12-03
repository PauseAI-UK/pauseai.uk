import type { APIRequestContext, Browser, Page } from "@playwright/test";
import { IMPORT_JOBS, importPath } from "@/lib/import-runs";
import { TEST_MPS } from "@/lib/politicians/test-mps";
import { runSql } from "@/scripts/fresh-database.mjs";
import { ROUTES } from "../routes";
import { addPauseCon, addPauseConEvents, addPauseConGuests } from "./conference-steps";
import { fillLetter, lookUpTestMp, sendLetter } from "./letter-steps";
import { addStaffAccount, logInAsStaff } from "./login-steps";
import { addPauseaiEmails, importPoliticians } from "./politician-steps";
import { WEBHOOK_AUTH } from "./postmark-steps";
import { importCivicrm, importLuma } from "./supporter-steps";
import { fakeTurnstile } from "./turnstile-steps";
import { BASE, expect, flowStorageState, madeUpAddress, frame, story, test } from "./fixtures";
import { openBubble, reload } from "./settle";
import type { Section } from "./report/frames";
import { accountsCopy } from "@/app/(staff)/staff/_components/accounts/copy";
import { shellCopy } from "@/app/(staff)/staff/_components/shell/copy";
import { politiciansCopy } from "@/app/(staff)/staff/_components/politicians/copy";
import { lettersCopy } from "@/app/(staff)/staff/_components/letters/copy";
import { emailCopy } from "@/app/(staff)/staff/_components/email/copy";
import { oversightCopy } from "@/lib/oversight/copy";

export const section: Section = { name: "Permissions", part: "Staff pages", order: 140 };

// Who sees what: supporter data only with `supporters`, wherever it would
// show; and the sessions an account has, which an admin, or its owner, can
// end. Each flow on its own database.

const staffEmail = () => `staff-${test.info().testId.replace(/\W/g, "").slice(-8)}@pauseai.uk`;
const testy = TEST_MPS[0];

/** Gives this flow's staff member an account with `permissions`, then logs them in, landing on `to` if given. */
async function logIn(page: Page, database: string, permissions: string[] = [], to?: string) {
  addStaffAccount(database, staffEmail(), permissions);
  await logInAsStaff(page, BASE, staffEmail(), to);
}

/** A letter to the test MP from `sender`, sent through the campaign page. */
async function writeLetter(page: Page, sender: string) {
  await fakeTurnstile(page);
  await lookUpTestMp(page, BASE, testy);
  await fillLetter(page, sender);
  await sendLetter(page, testy);
}

/** Postmark's bounce webhook for an email to `address` that we can't place, as a forwarded reply's might be. */
async function postBounce(request: APIRequestContext, address: string) {
  const bounce = await request.post(`${BASE}/api/postmark/bounce`, {
    headers: { Authorization: WEBHOOK_AUTH },
    data: {
      RecordType: "Bounce",
      Type: "HardBounce",
      TypeCode: 1,
      Name: "Hard bounce",
      Description: "The server was unable to deliver your message (ex: unknown user, mailbox not found).",
      Email: address,
      BouncedAt: "2026-10-16T12:00:00Z",
      Inactive: true,
      CanActivate: true,
    },
  });
  expect(await bounce.json()).toEqual({ recorded: true });
}

/** The ID of the politician named `name` in the flow's database. */
const politicianId = (database: string, name: string) =>
  runSql(database, `SELECT id FROM notable_people WHERE name = '${name}'`)[0];

test("No permissions", async ({ page, request, flowDatabase }) => {
  story(
    "Supporters have registered for events, joined as members and written to their MP, and one supporter's address has bounced. A staff member with no permissions logs in.",
  );
  await importPoliticians(request, BASE, flowDatabase);
  await importLuma(request, BASE);
  await importCivicrm(request, BASE);
  const sender = madeUpAddress("Jane Smith", 31);
  await writeLetter(page, sender);
  await postBounce(request, sender);
  // Everyone the flow's database knows of, by name and by every address.
  const secrets = runSql(
    flowDatabase,
    "SELECT name FROM supporter_identity WHERE name <> '' UNION SELECT email FROM supporter_identity",
  );
  expect(secrets).toContain(sender);
  expect(secrets).toContain("Jane Fixture");

  await logIn(page, flowDatabase);
  addPauseaiEmails(flowDatabase);
  // The conference of the route list's example, with Jane Fixture, one of the Luma import's people, going to a day of it.
  addPauseConEvents(flowDatabase);
  addPauseConGuests(flowDatabase, [["saturday", "usr-fixture-1"]]);
  addPauseCon(flowDatabase, staffEmail());
  await page.goto(`${BASE}/staff`);
  await frame(page, "The dashboard");
  story("No staff page they can open shows any supporter's name or email address.");
  const testyId = politicianId(flowDatabase, testy.name);
  const letterId = runSql(flowDatabase, "SELECT id FROM letters")[0];
  const supporterId = runSql(flowDatabase, "SELECT id FROM supporters ORDER BY id")[0];
  // One of PauseAI's letters, at its page under its mailing.
  const [pauseaiLetter] = runSql(
    flowDatabase,
    "SELECT '/staff/mailings/' || mailing_id || '/letters/' || id FROM letters_from_pauseai ORDER BY id LIMIT 1",
  );
  // A one-off email Jane sent her MP: her name and address stay hidden too.
  const [thread] = runSql(
    flowDatabase,
    `INSERT INTO one_off_threads (subject, someone_else, latest_at) VALUES ('${sender}', true, now()) RETURNING id`,
  );
  runSql(
    flowDatabase,
    `INSERT INTO one_off_thread_people (thread_id, notable_person_id) VALUES (${thread}, ${testyId});
     INSERT INTO one_off_messages (thread_id, account, gmail_message_id, gmail_thread_id, from_address, from_name, addresses, subject, at, from_us, blob_key, size)
     VALUES (${thread}, 'policy@pauseai.uk', 'leak-1', 't', '${sender}', 'Jane Smith', ARRAY['${sender}'], '${sender}', now(), false, 'fixture/one-off-volunteer.eml.gz', 1);`,
  );
  // The route list's examples of letters and asks are the fixture database's.
  const routes = [
    ...ROUTES.filter(
      (route) =>
        route.startsWith("/staff") &&
        !route.startsWith("/staff/login") &&
        !route.includes("/letters/1") &&
        !/^\/staff\/(asks\/|mailings\/\d+\/letters|one-off\/\d)/.test(route),
    ),
    "/staff/asks/frontier-ai-letter",
    "/staff/asks/frontier-ai-letter/edit",
    `/staff/one-off/${thread}`,
    pauseaiLetter,
    ...IMPORT_JOBS.map(importPath),
    `/staff/politicians/${testyId}`,
    `/staff/letters/${letterId}`,
    `/staff/letters/supporter/${supporterId}`,
    `/staff/supporters/${supporterId}`,
    `/staff/supporters/${supporterId}/erase`,
  ];
  for (const route of routes) {
    // The page as HTML, and as the RSC payload a client-side navigation fetches.
    for (const headers of [{}, { RSC: "1" }] as Record<string, string>[]) {
      const res = await page.request.get(`${BASE}${route}`, { headers });
      expect(res.status(), route).toBe(200);
      const body = await res.text();
      for (const secret of secrets) expect(body, `${route} ${JSON.stringify(headers)}`).not.toContain(secret);
    }
  }

  story(
    "The MP's page lists the letter written to them in their correspondence, sealed where it would say who wrote it.",
  );
  await page.goto(`${BASE}/staff/politicians/${testyId}`);
  const correspondence = page.getByRole("region", { name: politiciansCopy.politician.correspondence.title });
  await expect(correspondence.getByText(politiciansCopy.politician.history.unsignedLetter)).toBeVisible();
  await frame(page, "The MP's page");
  story("Its history says the same, and neither has a link to the letter.");
  await page.locator("summary", { hasText: politiciansCopy.politician.historyTitle }).click();
  await expect(
    page
      .getByRole("list", { name: politiciansCopy.politician.historyTitle })
      .getByText(politiciansCopy.politician.history.unsignedLetter),
  ).toBeVisible();
  await expect(page.locator(`a[href="/staff/letters/${letterId}"]`)).toHaveCount(0);
  await frame(page, "The MP's history");
});

test("An admin without Supporters", async ({ page, request, flowDatabase }) => {
  story("Jane writes to her MP, and her address bounces. An admin who can't see supporters looks at what went out.");
  await importPoliticians(request, BASE, flowDatabase);
  const sender = madeUpAddress("Jane Smith", 32);
  await writeLetter(page, sender);
  await postBounce(request, sender);
  await logIn(page, flowDatabase, ["admin"]);
  const secrets = runSql(
    flowDatabase,
    "SELECT name FROM supporter_identity WHERE name <> '' UNION SELECT email FROM supporter_identity",
  );
  expect(secrets).toContain(sender);
  for (const route of ["/staff/sent-emails", "/staff/audit-log", "/staff/audit-log/download?format=json"]) {
    const body = await (await page.request.get(`${BASE}${route}`)).text();
    for (const secret of secrets) expect(body, route).not.toContain(secret);
  }

  story("Sent emails says those to and from supporters aren't shown.");
  await page.goto(`${BASE}/staff/sent-emails`);
  await expect(page.getByText(oversightCopy.sentEmails.withheld)).toBeVisible();
  await frame(page, "The sent emails");

  story("The audit log says the same of its entries about supporters.");
  await page.goto(`${BASE}/staff/audit-log`);
  await expect(page.getByText(oversightCopy.changes.withheld)).toBeVisible();
  await frame(page, "The audit log");
});

test("Blocked addresses without Supporters", async ({ page, request, flowDatabase }) => {
  story(
    "Jane writes to an MP whose address bounces her letter. Staff without the Supporters permission can't open her letter, or Blocked addresses, the supporters' page.",
  );
  await importPoliticians(request, BASE, flowDatabase);
  const bouncy = TEST_MPS.find((mp) => mp.postcode === "ZZ99ZH")!;
  await fakeTurnstile(page);
  await lookUpTestMp(page, BASE, bouncy);
  await fillLetter(page, madeUpAddress("Jane Smith", 32));
  await sendLetter(page, bouncy);
  const messageId = runSql(flowDatabase, "SELECT message_id FROM email_sends WHERE purpose = 'letter'")[0];
  const bounce = await request.post(`${BASE}/api/postmark/bounce`, {
    headers: { Authorization: WEBHOOK_AUTH },
    data: {
      RecordType: "Bounce",
      MessageID: messageId,
      Type: "HardBounce",
      TypeCode: 1,
      Name: "Hard bounce",
      Description: "The server was unable to deliver your message (ex: unknown user, mailbox not found).",
      Email: "no-such-mailbox@pauseai.uk",
      BouncedAt: "2026-10-16T12:00:00Z",
      Inactive: true,
      CanActivate: true,
    },
  });
  expect(await bounce.json()).toEqual({ recorded: true });

  await logIn(page, flowDatabase);
  for (const closed of ["/staff/campaigns", "/staff/supporters/blocked-addresses"]) {
    await page.goto(`${BASE}${closed}`);
    await expect(page).toHaveURL(`${BASE}/staff`);
  }
  story("Addresses to fix, the politicians' page, names the letter that bounced, but doesn't link to it.");
  await page.goto(`${BASE}/staff/politicians/addresses-to-fix`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(politiciansCopy.addressesToFix.title);
  const blocked = page.getByRole("table").first().getByRole("row").filter({ hasText: "no-such-mailbox@pauseai.uk" });
  // Named, cut to its first words, with … to unfold it.
  await expect(blocked.getByRole("group").filter({ hasText: emailCopy.emails.letterTo })).toBeVisible();
  await expect(page.locator('a[href^="/staff/letters"]')).toHaveCount(0);
  await frame(page, "Addresses to fix");

  story("Given the Supporters permission, they can follow it to the letter.");
  // With supporters, the same page links to the letter.
  addStaffAccount(flowDatabase, staffEmail(), ["supporters"]);
  await reload(page);
  // The link is cut too, its whole name on hover.
  await blocked.getByTitle(`${emailCopy.emails.letterTo} ${bouncy.name}`).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    lettersCopy.letters.oneTitle("Jane Smith", bouncy.name),
  );
  await frame(page, "Jane's letter");
});

test("Unblocking a supporter's address", async ({ page, request, flowDatabase }) => {
  story(
    "An email to Jane Fixture bounces, so her address is blocked. It's a supporter's, so Addresses to fix, the politicians' page, has nothing: its frame is there, saying so.",
  );
  await importPoliticians(request, BASE, flowDatabase);
  await importLuma(request, BASE);
  await postBounce(request, "jane.fixture@example.com");
  await logIn(page, flowDatabase, ["supporters"]);

  await page.goto(`${BASE}/staff/politicians/addresses-to-fix`);
  await expect(page.getByText(emailCopy.emails.noBlocks)).toBeVisible();
  await frame(page, "Addresses to fix, empty");

  story("Blocked addresses lists her address.");
  await page.goto(`${BASE}/staff/supporters/blocked-addresses`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(shellCopy.nav.supporterEmails);
  const row = page.getByRole("table").first().getByRole("row").filter({ hasText: "jane.fixture@example.com" });
  await expect(row).toContainText(emailCopy.emails.kinds.hard);
  await frame(page, "Blocked addresses");

  story("Staff unblock it. Its row's button asks why first, for the audit log, and spaces alone won't do.");
  await openBubble(row.getByRole("button", { name: emailCopy.emails.unblockOpen }));
  const why = row.getByLabel(emailCopy.emails.note);
  await why.fill("   ");
  await row.getByRole("button", { name: emailCopy.emails.unblock, exact: true }).click();
  await expect(row.getByRole("alert")).toHaveText(emailCopy.unblockRefused.blank);
  await expect(why).toHaveAttribute("aria-invalid", "true");
  await frame(page, "No reason given", { window: true });

  story("They say why.");
  await why.fill("She gave us a new one");
  await frame(page, "Why they're unblocking it");
  await row.getByRole("button", { name: emailCopy.emails.unblock, exact: true }).click();
  await expect(page.getByText(emailCopy.emails.noBlocks)).toBeVisible();
  await frame(page, "Blocked addresses, empty");
});

/** Logs `email` in in a browser of its own, on the flow's database, and returns its page. */
async function otherBrowser(browser: Browser, database: string, email: string): Promise<Page> {
  const context = await browser.newContext({ storageState: flowStorageState(database) });
  const page = await context.newPage();
  await logInAsStaff(page, BASE, email);
  return page;
}

test("Logging out everywhere", async ({ page, browser, flowDatabase }) => {
  story("A staff member is logged in on two browsers. Their address, under Your account, leads to their own page.");
  const other = await otherBrowser(browser, flowDatabase, staffEmail());
  await logIn(page, flowDatabase, [], "/staff");
  // Your address in the sidebar leads to your own page (on a phone, inside the bar's menu).
  const link = page.locator('nav a[href="/staff/me"]').filter({ visible: true });
  if ((await link.count()) === 0) await page.locator("summary").click();
  await expect(link).toBeVisible();
  await frame(page, "The dashboard");

  story("Their page lists where they're logged in, and marks this browser.");
  await link.click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(accountsCopy.me.title);
  const sessions = page.getByRole("list", { name: accountsCopy.me.sessionsTitle }).getByRole("listitem");
  await expect(sessions).toHaveCount(2);
  await expect(sessions.filter({ hasText: accountsCopy.sessions.thisBrowser })).toHaveCount(1);
  await frame(page, "Where you're logged in");

  story("Log out everywhere logs the other browser out too.");
  await page.getByRole("button", { name: accountsCopy.sessions.logOutEverywhere }).click();
  await expect(page).toHaveURL(`${BASE}/staff/login`);
  await other.goto(`${BASE}/staff`);
  await expect(other).toHaveURL(`${BASE}/staff/login`);
  await frame(other, "The other browser");
  await other.context().close();
});

test("Sorting the accounts", async ({ page, flowDatabase }) => {
  story(
    "An admin sorts the accounts page by when each was last seen, the latest first, with those never seen at the end.",
  );
  await logIn(page, flowDatabase, ["admin"]);
  await page.goto(`${BASE}/staff/accounts`);
  await page.getByRole("link", { name: accountsCopy.accounts.columns.lastSeen }).click();
  await expect(page.locator('th[aria-sort="descending"]')).toContainText(accountsCopy.accounts.columns.lastSeen);
  await expect(page.getByRole("row").nth(1)).toContainText(staffEmail());
  await frame(page, "The accounts, last seen first");
});

test("Logging a colleague out", async ({ page, browser, flowDatabase }, testInfo) => {
  story(
    "An admin opens a colleague's page from Staff accounts. It says where they're logged in, how the account was added and when it last logged in.",
  );
  const colleague = `colleague-${testInfo.testId.replace(/\W/g, "").slice(-8)}@pauseai.uk`;
  const theirs = await otherBrowser(browser, flowDatabase, colleague);
  await logIn(page, flowDatabase, ["admin"]);
  await page.goto(`${BASE}/staff/accounts`);
  // The seeded admin has never been seen.
  await expect(page.getByRole("row").filter({ hasText: "admin@pauseai.uk" }).first()).toContainText(
    accountsCopy.accounts.never,
  );
  await frame(page, "Staff accounts");
  await page.getByRole("link", { name: colleague }).click();
  const sessions = page.getByRole("region", { name: accountsCopy.account.sessionsTitle });
  await expect(sessions.getByRole("listitem")).toHaveCount(1);
  await expect(page.getByRole("region", { name: accountsCopy.account.accountTitle })).toContainText(
    accountsCopy.accounts.addedByLogin,
  );
  await frame(page, "The colleague's page");

  story("They log the colleague out everywhere, and the colleague is logged out.");
  await sessions.getByRole("button", { name: accountsCopy.account.logOutEverywhere }).click();
  await expect(sessions).toContainText(accountsCopy.account.noSessions);
  await frame(page, "The colleague, logged in nowhere");
  story("The audit log says who ended whose sessions.");
  await theirs.goto(`${BASE}/staff`);
  await expect(theirs).toHaveURL(`${BASE}/staff/login`);

  await page.goto(`${BASE}/staff/audit-log`);
  await expect(page.getByRole("cell", { name: "end staff sessions" })).toBeVisible();
  await frame(page, "The audit log");
  await theirs.context().close();
});
