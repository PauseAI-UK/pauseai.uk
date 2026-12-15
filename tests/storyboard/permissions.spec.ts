import type { APIRequestContext, Browser, Page } from "@playwright/test";
import { IMPORT_JOBS, importPath } from "@/lib/import-runs";
import { TEST_MPS } from "@/lib/politicians/test-mps";
import { runSql } from "@/scripts/fresh-database.mjs";
import { ROUTES } from "../routes";
import { addPauseCon, pauseConOnLuma } from "./conference-steps";
import { fillLetter, lookUpTestMp, sendLetter } from "./letter-steps";
import {
  addStaffAccount,
  EVERYTHING,
  expectClosed,
  logInAsStaff,
  opensClosedPages,
  STAFF,
  staffEmail,
  WITH_SUPPORTERS,
} from "./login-steps";
import { addPauseaiEmails, importPoliticians } from "./politician-steps";
import { WEBHOOK_AUTH } from "./postmark-steps";
import { importCivicrm, importFromLuma, importLuma } from "./supporter-steps";
import { fakeTurnstile } from "./turnstile-steps";
import { BASE, expect, flowStorageState, madeUpAddress, frame, story, test } from "./fixtures";
import { openBubble, reload } from "./settle";
import type { Section } from "./report/frames";
import { accountsCopy } from "@/app/(staff)/staff/_components/accounts/copy";
import { shellCopy } from "@/app/(staff)/staff/_components/shell/copy";
import { politiciansCopy } from "@/app/(staff)/staff/_components/politicians/copy";
import { lettersCopy } from "@/app/(staff)/staff/_components/letters/copy";
import { emailCopy } from "@/app/(staff)/staff/_components/email/copy";
import { dashboardCopy } from "@/app/(staff)/staff/_components/dashboard/copy";
import { broadcastsCopy } from "@/lib/broadcasts/copy";
import { flowId } from "./flow-id";

export const section: Section = { name: "Permissions", part: "Staff pages", order: 140 };

// Who can open what: a new account's parts, and the page that says a part
// can't be opened; and the sessions an account has, which an admin, or its
// owner, can end. Each flow on its own database.

const testy = TEST_MPS[0];

/** Gives this flow's staff member an account with `permissions`, then logs them in, landing on `to` if given. */
async function logIn(page: Page, database: string, permissions: string[] = STAFF, to?: string) {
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

test("A new account", async ({ page, request, flowDatabase }) => {
  opensClosedPages();
  story(
    "Supporters have registered for events, joined as members and written to their MP, and one supporter's address has bounced. Someone logs in to the staff site for the first time.",
  );
  await importPoliticians(request, BASE, flowDatabase);
  // The conference of the route list's example, with Jane Fixture, one of the Luma import's people, going to a day of it.
  const jane = { name: "Jane Fixture", email: "jane.fixture@example.com", user: "usr-fixture-1" };
  await importFromLuma(request, flowDatabase, pauseConOnLuma([{ day: "saturday", ...jane }]));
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

  // No account yet: logging in makes one, which opens what a new account does.
  await logInAsStaff(page, BASE, staffEmail(), "/staff");
  addPauseaiEmails(flowDatabase);
  addPauseCon(flowDatabase, staffEmail());
  await page.goto(`${BASE}/staff`);
  // The sidebar (behind the bar's menu on a phone, so read from the DOM) has Press, and nothing of Supporters.
  await expect(page.locator('nav a[href="/staff/outreach/press"]').first()).toBeAttached();
  await expect(page.locator('nav a[href^="/staff/supporters/"]')).toHaveCount(0);
  // None of the dashboard's numbers is in Press or Asks, so it has none.
  await expect(page.getByText(dashboardCopy.home.dashboard.noTiles)).toBeVisible();
  await frame(page, "The dashboard, with Press and Asks");
  story(
    "They can open the dashboard, Your account, Press and Asks, and none of those shows any supporter's name or email address. Every other page says they can't open it.",
  );
  const testyId = politicianId(flowDatabase, testy.name);
  const letterId = runSql(flowDatabase, "SELECT id FROM letters")[0];
  const supporterId = runSql(flowDatabase, "SELECT id FROM supporters ORDER BY id")[0];
  // The route list's examples of letters and asks are the fixture database's.
  const routes = [
    ...ROUTES.filter(
      (route) =>
        route.startsWith("/staff") &&
        !route.startsWith("/staff/login") &&
        !route.includes("/letters/1") &&
        !/^\/staff\/politicians\/(asks\/|mailings\/\d+\/letters|correspondence\/one-off\/\d)/.test(route),
    ),
    "/staff/politicians/asks/frontier-ai-letter",
    "/staff/politicians/asks/frontier-ai-letter/edit",
    ...IMPORT_JOBS.map(importPath),
    `/staff/politicians/people/${testyId}`,
    `/staff/supporters/campaigns/letters/${letterId}`,
    `/staff/supporters/people/${supporterId}/letters`,
    `/staff/supporters/people/${supporterId}`,
    `/staff/supporters/people/${supporterId}/erase`,
  ];
  const opens = (route: string) =>
    ["/staff", "/staff/me"].includes(route) ||
    /^\/staff\/(outreach\/press|politicians\/asks)(\/|$)/.test(route.split("?")[0]);
  expect(routes.filter(opens).length).toBeGreaterThan(3);
  for (const route of routes) {
    // The page as HTML, and as the RSC payload a client-side navigation fetches.
    for (const headers of [{}, { RSC: "1" }] as Record<string, string>[]) {
      const res = await page.request.get(`${BASE}${route}`, { headers });
      const body = await res.text();
      // A page that has begun streaming before it found it can't be opened answers 200, with Next's marker of it.
      const closed = res.status() === 403 || body.includes("NEXT_HTTP_ERROR_FALLBACK;403");
      expect(closed, route).toBe(!opens(route));
      if (opens(route)) expect(res.status(), route).toBe(200);
      for (const secret of secrets) expect(body, `${route} ${JSON.stringify(headers)}`).not.toContain(secret);
    }
  }

  story("A supporter's page is in Supporters, so it names the part they'd need and who can tick it for them.");
  await page.goto(`${BASE}/staff/supporters/people/${supporterId}`);
  await expectClosed(page, "supporters/people");
  await expect(page.getByRole("link", { name: "admin@pauseai.uk" })).toBeVisible();
  await frame(page, "A page they can't open");
});

test("A supporter's letter on their MP's page", async ({ page, request, flowDatabase }) => {
  story("Jane Smith writes to her MP. A staff member opens the MP's page.");
  await importPoliticians(request, BASE, flowDatabase);
  const sender = madeUpAddress("Jane Smith", 33);
  await writeLetter(page, sender);
  await logIn(page, flowDatabase, WITH_SUPPORTERS);
  const letterId = runSql(flowDatabase, "SELECT id FROM letters")[0];
  await page.goto(`${BASE}/staff/politicians/people/${politicianId(flowDatabase, testy.name)}`);
  story(
    "Her letter is in the MP's correspondence and history as a constituent's, with its campaign and status, and a link to it. Her name and words are only on the Supporters pages, so not here, for anyone.",
  );
  await page.locator("summary", { hasText: politiciansCopy.politician.historyTitle }).click();
  await expect(
    page
      .getByRole("list", { name: politiciansCopy.politician.historyTitle })
      .getByText(politiciansCopy.politician.history.letter),
  ).toBeVisible();
  await expect(page.getByText("Jane Smith")).toHaveCount(0);
  await expect(page.locator(`a[href="/staff/supporters/campaigns/letters/${letterId}"]`).first()).toBeVisible();
  await frame(page, "The MP's page");
  // Nothing of her reaches the browser from the Politicians pages her letter is on: each as HTML, as the RSC payload
  // a client-side navigation fetches, and Correspondence's download.
  const mpPage = `/staff/politicians/people/${politicianId(flowDatabase, testy.name)}`;
  const correspondence = "/staff/politicians/correspondence";
  for (const route of [mpPage, `${correspondence}?flag=test`, `${correspondence}?flag=test&q=Jane`]) {
    for (const headers of [{}, { RSC: "1" }] as Record<string, string>[]) {
      const body = await (await page.request.get(`${BASE}${route}`, { headers })).text();
      for (const hers of ["Jane Smith", sender])
        expect(body, `${route} ${JSON.stringify(headers)}`).not.toContain(hers);
    }
  }
  const csv = await (await page.request.get(`${BASE}${correspondence}/download?format=csv&flag=test`)).text();
  expect(csv).toContain(lettersCopy.letters.constituent);
  for (const hers of ["Jane Smith", sender]) expect(csv).not.toContain(hers);
  story("The link leads to the letter, in Campaigns, with her name.");
  await page.locator(`a[href="/staff/supporters/campaigns/letters/${letterId}"]`).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    lettersCopy.letters.oneTitle("Jane Smith", testy.name),
  );
  await frame(page, "Jane's letter");
});

test("A button that needs another part", async ({ page, request, flowDatabase }) => {
  opensClosedPages();
  story(
    "A staff member can open Events, but not Broadcasts. An event's page lists its guests, with a button to email those going, as it does for everyone.",
  );
  await importLuma(request, BASE);
  await logIn(page, flowDatabase);
  await page.goto(`${BASE}/staff/outreach/events`);
  await page.getByRole("link", { name: "PauseAI London: Protest at Parliament" }).click();
  const going = page.getByRole("button", { name: broadcastsCopy.broadcastPages.emailGoing(4) });
  await expect(going).toBeVisible();
  await frame(page, "The event's page");

  story("The button starts a broadcast, so pressing it says they need Broadcasts, and who can give it.");
  await going.click();
  await expectClosed(page, "supporters/broadcasts");
  await expect(page).toHaveURL(`${BASE}/staff/supporters/broadcasts`);
  await frame(page, "Broadcasts, which they can't open");
});

test("Addresses to fix without Supporters", async ({ page, request, flowDatabase }) => {
  opensClosedPages();
  story(
    "Jane writes to an MP whose address bounces her letter. A staff member who can open Politicians but not Supporters looks at Addresses to fix.",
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
  story("Addresses to fix names the letter that bounced, and links to it, as it does for everyone.");
  await page.goto(`${BASE}/staff/politicians/addresses-to-fix`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(politiciansCopy.addressesToFix.title);
  const blocked = page.getByRole("table").first().getByRole("row").filter({ hasText: "no-such-mailbox@pauseai.uk" });
  // The link is cut to its first words, its whole name in its tip.
  const letter = blocked.getByRole("link", { name: new RegExp(`^${emailCopy.emails.letterTo}`) });
  await expect(letter).toHaveAccessibleDescription(`${emailCopy.emails.letterTo} ${bouncy.name}`);
  await frame(page, "Addresses to fix");

  story("The letter is in Campaigns, which they can't open, so its page says so.");
  await letter.click();
  await expectClosed(page, "supporters/campaigns");
  await frame(page, "The letter, in a part they can't open");

  story("An admin ticks Supporters for them, and the same address shows the letter.");
  addStaffAccount(flowDatabase, staffEmail(), WITH_SUPPORTERS);
  await reload(page);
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
  await logIn(page, flowDatabase, WITH_SUPPORTERS);

  await page.goto(`${BASE}/staff/politicians/addresses-to-fix`);
  await expect(page.getByText(emailCopy.emails.noBlocks)).toBeVisible();
  await frame(page, "Addresses to fix, empty");

  story("Blocked addresses lists her address.");
  await page.goto(`${BASE}/staff/supporters/blocked-addresses`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(shellCopy.nav.parts["supporters/blocked-addresses"]);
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
  await logIn(page, flowDatabase, EVERYTHING);
  await page.goto(`${BASE}/staff/admin/accounts`);
  await page.getByRole("link", { name: accountsCopy.accounts.columns.lastSeen }).click();
  await expect(page.locator('th[aria-sort="descending"]')).toContainText(accountsCopy.accounts.columns.lastSeen);
  await expect(page.getByRole("row").nth(1)).toContainText(staffEmail());
  await frame(page, "The accounts, last seen first");
});

test("Logging a colleague out", async ({ page, browser, flowDatabase }) => {
  story(
    "An admin opens a colleague's page from Staff accounts. It says where they're logged in, how the account was added and when it last logged in.",
  );
  const colleague = `colleague-${flowId()}@pauseai.uk`;
  const theirs = await otherBrowser(browser, flowDatabase, colleague);
  await logIn(page, flowDatabase, EVERYTHING);
  await page.goto(`${BASE}/staff/admin/accounts`);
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

  await page.goto(`${BASE}/staff/admin/audit-log`);
  await expect(page.getByRole("cell", { name: "end staff sessions" })).toBeVisible();
  await frame(page, "The audit log");
  await theirs.context().close();
});
