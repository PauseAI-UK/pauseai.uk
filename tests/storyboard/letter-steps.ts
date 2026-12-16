// Email your MP, as a supporter goes through it: finding their MP by
// postcode, writing the letter and sending it; and the letter it makes, as
// staff find it. Every step takes the host, so a flow can run against any
// build.
import { expect, type Page } from "@playwright/test";
import { campaigns, copy } from "@/lib/content/pauseai-uk/email-your-mp";
import { TEST_MPS, type TestMp } from "@/lib/politicians/test-mps";
import { runSql } from "@/scripts/fresh-database.mjs";
import { BASE } from "./fixtures";
import { logIn, WITH_SUPPORTERS } from "./login-steps";
import { hydrated } from "./settle";
import { fakeTurnstile } from "./turnstile-steps";

// Redirects to the first campaign.
const TOOL_PAGE = "/campaigns";

/** Each campaign's subject, as the migrations publish its first letter (campaign_letters), by its slug. */
export const SUBJECTS: Record<string, string> = {
  [campaigns[0].slug]: "Request to co-sign letter on frontier AI risks",
  [campaigns[1].slug]: "Request to support the Artificial Superintelligence Bill",
};

/** The bill's letter's part for an MP who signed ControlAI's letter, as the migrations publish it. */
export const BILL_THANKS = "Thank you for signing the ControlAI letter to the Prime Minister in support of the Bill.";

/** Opens the tool and fills in the name, Jane Smith unless told otherwise, and a postcode, without looking it up yet. */
export async function openLookup(
  page: Page,
  base: string,
  postcode = "ZZ9 9ZZ",
  path = TOOL_PAGE,
  name = "Jane Smith",
) {
  const response = await page.goto(`${base}${path}`);
  if (!response?.ok()) throw new Error(`${base}${path} returned ${response?.status()}: is the tool deployed there?`);
  // Hydrated, so Find my MP looks up rather than going nowhere.
  await hydrated(page);
  // Filling scrolls the field into view; a font that swaps in afterwards
  // moves the page under it, and the frame with it.
  await page.evaluate(() => document.fonts.ready);
  await page.getByLabel(copy.lookup.nameLabel).fill(name);
  await page.getByLabel(copy.lookup.addressLabel).fill("1 High Street, Testville");
  await page.getByLabel(copy.lookup.postcodeLabel).fill(postcode);
}

/**
 * Looks up a test MP, ZZ99ZZ unless told otherwise, as `name`, and waits
 * for them and their letter. Fails fast, saying why, rather than waiting out the test's
 * timeout for a field or a heading that will never appear.
 */
export async function lookUpTestMp(page: Page, base: string, mp: TestMp = TEST_MPS[0], name?: string) {
  await openLookup(page, base, `${mp.postcode.slice(0, -3)} ${mp.postcode.slice(-3)}`, undefined, name);
  await page.getByRole("button", { name: copy.lookup.button }).click();

  const found = page.getByRole("heading", { name: mp.name });
  const refused = page.locator("p[role=alert]");
  await found.or(refused).first().waitFor({ timeout: 10_000 });
  if (await refused.isVisible()) {
    throw new Error(
      `${mp.postcode} on ${base} said: "${await refused.textContent()}". Does its database have the test MP?`,
    );
  }
  if (await page.getByText(copy.lookup.noEmail).isVisible()) {
    throw new Error(`The test MP on ${base} has no email, so there's no form: set TEST_MP_EMAIL there.`);
  }
}

/** Fills in the letter form and goes to its preview. Nothing is sent yet. */
export async function fillLetter(page: Page, email: string) {
  await page.getByLabel(copy.form.emailLabel).fill(email);
  await page.getByRole("button", { name: copy.form.preview }).click();
  await page.getByRole("button", { name: copy.preview.send }).waitFor();
}

/** Sends the letter from its preview, and waits for the "sent" page. */
export async function sendLetter(page: Page, mp: TestMp = TEST_MPS[0]) {
  await page.getByRole("button", { name: copy.preview.send }).click();
  // The thanks is the page's first status; a second send's line is another, under it.
  await expect(page.getByRole("status").first()).toHaveText(copy.sent.body(mp.name));
}

/** The ID of the newest letter `sender` wrote, on the flow's `database`. */
export function letterIdOf(database: string, sender: string): string {
  const [id] = runSql(
    database,
    `SELECT s.id FROM letters_from_supporters s JOIN form_entries f ON f.id = s.entry_id
     WHERE f.email = '${sender}' ORDER BY s.id DESC LIMIT 1`,
  );
  return id;
}

/** Writes to `mp` as `sender`, signed `name`, then, logged in, sees it sent, and gives the letter's ID. */
export async function sentLetterId(
  page: Page,
  database: string,
  sender: string,
  mp = TEST_MPS[0],
  name = "Jane Smith",
): Promise<string> {
  await fakeTurnstile(page);
  await lookUpTestMp(page, BASE, mp, name);
  await fillLetter(page, sender);
  await sendLetter(page, mp);
  await page.goto(`${BASE}/staff/supporters/campaigns/${campaigns[0].slug}`);
  if (new URL(page.url()).pathname === "/staff/login") await logIn(page, database, WITH_SUPPORTERS);
  await page.goto(`${BASE}/staff/supporters/campaigns/${campaigns[0].slug}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  return letterIdOf(database, sender);
}

/**
 * Publishes a letter for campaign `slug` on the flow's `database`, as staff
 * would on its page, for a campaign in the code that the migrations make
 * with none: a greeting, a line naming the constituency, and the sender.
 */
export function publishLetter(database: string, slug: string, subject: string) {
  const text = (value: string) => ({ type: "text", text: value });
  const field = (name: string) => ({ type: "field", attrs: { field: name } });
  const body = {
    type: "doc",
    content: [
      { type: "paragraph", content: [text("Dear "), field("salutation"), text(",")] },
      {
        type: "paragraph",
        content: [text("As your constituent in "), field("constituency"), text(", I ask you to back a pause.")],
      },
      { type: "paragraph", content: [field("sender")] },
    ],
  };
  runSql(
    database,
    `INSERT INTO campaign_letters (campaign, subject, body, updated_by, published_at, published_by)
     VALUES ('${slug}', '${subject}', '${JSON.stringify(body)}', 'jo@pauseai.uk', now(), 'jo@pauseai.uk')`,
  );
}
