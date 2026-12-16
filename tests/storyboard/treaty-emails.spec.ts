import { unmarked } from "@/components/ui/Marked";
import { emailSettingsCopy as settingsCopy } from "@/lib/content/email-settings";
import { broadcastsCopy } from "@/lib/broadcasts/copy";
import { TREATY_ORGANISATION } from "@/lib/organisations";
import { supportersCopy } from "@/app/(staff)/staff/_components/supporters/copy";
import { keysCopy } from "@/app/(staff)/staff/_components/keys/copy";
import { shellCopy } from "@/app/(staff)/staff/_components/shell/copy";
import { emailCopy } from "@/app/(staff)/staff/_components/email/copy";
import { accountsCopy } from "@/app/(staff)/staff/_components/accounts/copy";
import { BASE, expect, frame, story, test } from "./fixtures";
import { caretInEmpty } from "./editor-steps";
import { emailFrame } from "./email-frame";
import { logInAsStaff, staffEmail } from "./login-steps";
import { addStaffAccountAt, addSupportersAt, visitAs } from "./organisation-steps";
import { addRowTo } from "./rows";
import { flowId } from "./flow-id";
import { sql } from "../build";
import { newestEmail } from "./outbox-steps";
import type { Section } from "./report/frames";
import { hydrated, inView, openBubble } from "./settle";

export const section: Section = { name: "AI Treaty Now's emails", part: "Staff pages", order: 92 };

// AI Treaty Now's emails, at its own address: its Postmark server on its
// Keys page; an email to its Updates, from its own name and address, with
// its postal address at the foot; its contact preferences page, which an
// email's unsubscribe link opens, with its Updates alone; and its own
// mailbox's Gmail, connected from Your account.

const treaty = TREATY_ORGANISATION;
const copy = broadcastsCopy.broadcastPages;
const DANA = "dana.treaty@example.com";

/**
 * Dana, a supporter of AI Treaty Now from its march's form, which is a yes
 * to its Updates by email, and her copy of its March news, sent yesterday,
 * as sending leaves one: its unsubscribe link's path.
 */
function danasCopy(database: string): string {
  addSupportersAt(database, treaty, [{ first: "Dana", last: "Treaty", email: DANA }]);
  const token = `flow-treaty-${flowId(10)}`;
  const sentAt = sql("fixture.now() - interval '1 day'");
  const mailing = addRowTo(database, "mailings", {
    title: "March news",
    subject: "March news",
    topic: "newsletter",
    also_topics: ["events"],
    filter: { list: "supporters", params: {} },
    body: { type: "doc", content: [] },
    created_by: "admin@pauseai.uk",
    sent_from: "hello@aitreaty.now",
    from_name: "AI Treaty Now",
    provider: "postmark",
    due_at: sentAt,
    state: "sent",
    org_id: treaty.id,
  });
  addRowTo(database, "broadcast_messages", {
    mailing_id: mailing.id,
    supporter_id: sql(
      `(SELECT supporter_id FROM supporter_links WHERE matched_value = '${DANA}' AND org_id = ${treaty.id})`,
    ),
    address: DANA,
    status: "delivered",
    link_token_hash: sql(`encode(sha256(convert_to('${token}', 'UTF8')), 'hex')`),
    topics: ["newsletter", "events"],
    sent_at: sentAt,
    org_id: treaty.id,
  });
  return `/contact-preferences/m/${token}`;
}

test("AI Treaty Now's Postmark server", async ({ page, flowDatabase }) => {
  story(
    "An admin at AI Treaty Now opens its Keys. Its Postmark card says there's no server token yet, so nothing can be emailed.",
  );
  addStaffAccountAt(flowDatabase, treaty, staffEmail(), ["admin"]);
  await visitAs(page, treaty);
  await logInAsStaff(page, BASE, staffEmail(), "/staff/admin/keys");
  const card = page.getByRole("region", { name: new RegExp(`${keysCopy.outside.postmark.name}$`) });
  await expect(card.getByText(keysCopy.outside.postmark.stands.none)).toBeVisible();
  await inView(card);
  await frame(page, "Postmark, with no token yet");

  story(
    "They paste the server token from Postmark. The card names the server, and says neither stream has its webhook yet, all that is left of its setup.",
  );
  const token = card.getByRole("listitem").filter({ hasText: keysCopy.keys.postmark });
  const bubble = await openBubble(token.getByRole("button", { name: keysCopy.paste.paste }));
  await bubble.getByLabel(keysCopy.paste.label).fill("token-for-the-treaty");
  await bubble.getByRole("button", { name: keysCopy.paste.save }).click();
  await expect(card.getByRole("link", { name: "aitreaty.now website" })).toBeVisible();
  const lines = keysCopy.setup.lines;

  await expect(card.getByText(lines["outbound-webhook"].none)).toBeVisible();
  await inView(card);
  await frame(page, "Its server, its webhooks still to add");

  story(
    "The webhook's password, which the site made, has buttons to copy it and the webhook's URL, at AI Treaty Now's own address, and its \"i\" says how to set up the webhooks on Postmark.",
  );
  const help = await openBubble(card.getByRole("button", { name: keysCopy.help.keys["postmark-webhook"].name }));
  await expect(help.getByText(unmarked(keysCopy.help.keys["postmark-webhook"].steps[1]))).toBeVisible();
  await expect(card.getByRole("button", { name: keysCopy.help.copyPassword })).toBeVisible();
  await frame(page, "Where Postmark sends its webhooks");
});

test("An email to AI Treaty Now's Updates", async ({ page, flowDatabase }) => {
  story(
    "Staff at AI Treaty Now start a new broadcast. It can only be an email, as AI Treaty Now has no way to send texts, and its one list is Updates.",
  );
  addStaffAccountAt(flowDatabase, treaty, staffEmail(), ["supporters", "admin"]);
  await visitAs(page, treaty);
  await logInAsStaff(page, BASE, staffEmail(), "/staff/supporters/broadcasts/new");
  const channel = page.getByRole("radiogroup", { name: copy.consentChannel });
  await expect(channel.getByRole("radio")).toHaveCount(1);
  await channel.getByRole("radio", { name: copy.channels.email }).click();
  const lists = page.getByRole("group", { name: copy.facts.list });
  await frame(page, "New broadcast, by email alone");

  story("Choosing Updates makes the draft: from AI Treaty Now at hello@aitreaty.now, signed with its name.");
  await lists
    .getByRole("radio", { name: supportersCopy.supporters.filters.lists["updates-events"], exact: true })
    .click();
  await expect(page).toHaveURL(/\/staff\/supporters\/broadcasts\/\d+$/);
  await expect(page.getByText("hello@aitreaty.now").filter({ visible: true }).first()).toBeVisible();
  await frame(page, "The new email, from AI Treaty Now");

  story(
    "They write a subject and a line, and send themselves a test. Its foot says why it came, links to AI Treaty Now's contact preferences, and gives its postal address.",
  );
  await page.getByLabel(copy.subject).fill("March news");
  // On the empty line under the greeting, above the sign-off.
  await caretInEmpty(page.getByRole("textbox", { name: copy.emailLabel }), 1);
  await page.keyboard.type("See you in San Francisco.");
  const preview = page.getByRole("region", { name: copy.sections.preview });
  await expect(preview.getByText("See you in San Francisco.")).toBeVisible();
  await preview.getByRole("button", { name: copy.sendTest }).click();
  await expect(preview.getByText(copy.testSent(staffEmail()))).toBeVisible();
  const email = newestEmail((one) => one.To.includes(`<${staffEmail()}>`))!;
  expect(email.From).toBe('"AI Treaty Now" <hello@aitreaty.now>');
  expect(email.TextBody).toContain(settingsCopy.postalAddress(treaty.name, treaty.email.postalAddress!));
  await emailFrame(page, email, "The test copy, with AI Treaty Now's address");

  story("Its Sent emails list the test copy.");
  await page.goto(`${BASE}/staff/admin/sent-emails`);
  await expect(page.getByText("March news").first()).toBeVisible();
  await frame(page, "AI Treaty Now's Sent emails");
});

test("Unsubscribing from AI Treaty Now's email", { tag: "@phone" }, async ({ page, flowDatabase }) => {
  story(
    "Dana follows the unsubscribe link in AI Treaty Now's March news. It opens AI Treaty Now's contact preferences, in its own look, with the button to unsubscribe from its Updates first.",
  );
  const path = danasCopy(flowDatabase);
  await visitAs(page, treaty);
  await page.goto(`${BASE}${path}`);
  await hydrated(page);
  const updates = settingsCopy.inSentence.newsletter(treaty.name);
  await expect(page.getByRole("heading", { name: settingsCopy.unsubscribe.title(updates) })).toBeVisible();
  await frame(page, "AI Treaty Now's contact preferences, from its email");

  story(
    "She unsubscribes. Below, its Updates are the only thing it sends her, now off by email, with nothing of PauseAI Global's or Stop everything.",
  );
  await page.getByRole("button", { name: settingsCopy.unsubscribe.button }).click();
  await expect(page.getByRole("heading", { name: settingsCopy.unsubscribe.done(updates) })).toBeVisible();
  const card = page.getByRole("group", { name: settingsCopy.topics.newsletter(treaty.name), exact: false });
  await expect(card.getByRole("checkbox", { name: settingsCopy.ways.email })).not.toBeChecked();
  await expect(page.getByText(settingsCopy.stopAll.title)).toHaveCount(0);
  await frame(page, "Unsubscribed from its Updates");
});

test("AI Treaty Now's blocked addresses", async ({ page, flowDatabase }) => {
  story(
    "An email of AI Treaty Now's bounced off Dana's address, so it's blocked. Its staff see it in its own Blocked addresses, where they can unblock it.",
  );
  addSupportersAt(flowDatabase, treaty, [{ first: "Dana", last: "Treaty", email: DANA }]);
  const bounce = addRowTo(flowDatabase, "email_problems", {
    address: DANA,
    message_id: "treaty-bounce",
    kind: "hard",
    reason: "Unknown user",
    can_reset: true,
    details: { type: "HardBounce" },
    org_id: treaty.id,
  });
  addRowTo(flowDatabase, "email_blocks", { address: DANA, problem_id: bounce.id, org_id: treaty.id });
  addStaffAccountAt(flowDatabase, treaty, staffEmail(), ["supporters"]);
  await visitAs(page, treaty);
  await logInAsStaff(page, BASE, staffEmail(), "/staff/supporters/blocked-addresses");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(shellCopy.nav.parts["supporters/blocked-addresses"]);
  await expect(page.getByText(DANA).first()).toBeVisible();
  await frame(page, "AI Treaty Now's blocked addresses");
});

test("AI Treaty Now's mailbox", async ({ page, flowDatabase }) => {
  story(
    "Someone logs in to AI Treaty Now's staff pages as its shared mailbox, hello@aitreaty.now, and opens Your account. It offers to connect the mailbox's Gmail.",
  );
  const hello = "hello@aitreaty.now";
  addStaffAccountAt(flowDatabase, treaty, hello, []);
  await visitAs(page, treaty);
  await logInAsStaff(page, BASE, hello, "/staff/me");
  const gmail = emailCopy.gmail;
  await expect(page.getByRole("heading", { name: gmail.title })).toBeVisible();
  await frame(page, "Your account, with Connect Gmail");

  story("They connect it. The site now reads replies to AI Treaty Now's broadcasts from it.");
  await page.getByRole("link", { name: gmail.connect }).click();
  await expect(page.getByText(gmail.outcomes.connected)).toBeVisible();
  await expect(page.getByRole("heading", { name: gmail.connectedTitle })).toBeVisible();
  await frame(page, "Its Gmail, connected");

  story(
    "A PauseAI UK staff member working at AI Treaty Now opens Your account there. It has no Gmail, as only an aitreaty.now mailbox connects there.",
  );
  addStaffAccountAt(flowDatabase, treaty, staffEmail(), ["supporters/people"]);
  await logInAsStaff(page, BASE, staffEmail(), "/staff/me");
  await expect(page.getByRole("heading", { level: 1, name: accountsCopy.me.title })).toBeVisible();
  await expect(page.getByRole("heading", { name: gmail.title })).toHaveCount(0);
  await frame(page, "Your account, with no Gmail");
});
