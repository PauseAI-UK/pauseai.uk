import { staffHref } from "@/lib/staff-links";
import { ALLIANCE_HOST } from "@/lib/site-hosts";
import { unmarked } from "@/lib/marked";
import { emailSettingsCopy as settingsCopy } from "@/lib/content/email-settings";
import { broadcastsCopy } from "@/lib/broadcasts/copy";
import { ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { supportersCopy } from "@/app/(staff)/staff/_components/supporters/copy";
import { keysCopy } from "@/app/(staff)/staff/_components/keys/copy";
import { shellCopy } from "@/app/(staff)/staff/_components/shell/copy";
import { emailCopy } from "@/app/(staff)/staff/_components/email/copy";
import { accountsCopy } from "@/app/(staff)/staff/_components/accounts/copy";
import { addressOf, expect, frame, story, test } from "./fixtures";
import { caretInEmpty } from "./editor-steps";
import { emailFrame } from "./email-frame";
import { logInAsStaff, staffEmail } from "./login-steps";
import { addStaffAccountAt, addSupportersAt } from "./organisation-steps";
import { addRowTo } from "./rows";
import { flowId } from "./flow-id";
import { sql } from "../build";
import { newestEmail } from "./outbox-steps";
import { fakeTurnstile } from "./turnstile-steps";
import type { Section } from "./report/frames";
import { hydrated, inView, openBubble } from "./settle";

export const section: Section = { name: "March to Freeze AI's emails", part: "Staff pages", order: 92 };

// March to Freeze AI's emails, at its own address: its Postmark server on its
// Keys page; an email to its Updates, from its own name and address, with
// its postal address at the foot; its contact preferences page, which an
// email's unsubscribe link opens, with its Updates alone, and which emails
// a link to itself at its own address; and its own mailbox's Gmail,
// connected from Your account.

const alliance = ALLIANCE_ORGANISATION;
const copy = broadcastsCopy.broadcastPages;
const DANA = "dana.alliance@example.com";

/**
 * Dana, a supporter of March to Freeze AI from its march's form, which is a yes
 * to its Updates by email, and her copy of its March news, sent yesterday,
 * as sending leaves one: its unsubscribe link's path.
 */
function danasCopy(database: string): string {
  addSupportersAt(database, alliance, [{ first: "Dana", last: "Treaty", email: DANA }]);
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
    sent_from: `hello@${ALLIANCE_HOST}`,
    from_name: "March to Freeze AI",
    provider: "postmark",
    due_at: sentAt,
    state: "sent",
    org_id: alliance.id,
  });
  addRowTo(database, "broadcast_messages", {
    mailing_id: mailing.id,
    supporter_id: sql(
      `(SELECT supporter_id FROM supporter_links WHERE matched_value = '${DANA}' AND org_id = ${alliance.id})`,
    ),
    address: DANA,
    status: "delivered",
    link_token_hash: sql(`encode(sha256(convert_to('${token}', 'UTF8')), 'hex')`),
    topics: ["newsletter", "events"],
    sent_at: sentAt,
    org_id: alliance.id,
  });
  return `/contact-preferences/m/${token}`;
}

test("March to Freeze AI's Postmark server", async ({ page, flowDatabase }) => {
  story(
    "An admin at March to Freeze AI opens its Keys. Its Postmark card says there's no server token yet, so nothing can be emailed.",
  );
  addStaffAccountAt(flowDatabase, alliance, staffEmail(), ["admin"]);
  await logInAsStaff(page, addressOf(alliance), staffEmail(), staffHref.keys);
  const card = page.getByRole("region", { name: new RegExp(`${keysCopy.outside.postmark.name}$`) });
  await expect(card.getByText(keysCopy.outside.postmark.stands.none)).toBeVisible();
  await inView(card);
  await frame(page, "Postmark, with no token yet");

  story(
    "They paste the server token from Postmark. The card names the server, and says neither stream has its webhook yet, all that is left of its setup.",
  );
  const token = card.getByRole("listitem").filter({ hasText: keysCopy.keys.postmark });
  const bubble = await openBubble(token.getByRole("button", { name: keysCopy.paste.paste }));
  await bubble.getByLabel(keysCopy.paste.label).fill("token-for-the-alliance");
  await bubble.getByRole("button", { name: keysCopy.paste.save }).click();
  await expect(card.getByRole("link", { name: `${ALLIANCE_HOST} website` })).toBeVisible();
  const lines = keysCopy.setup.lines;

  await expect(card.getByText(lines["outbound-webhook"].none)).toBeVisible();
  await inView(card);
  await frame(page, "Its server, its webhooks still to add");

  story(
    "The webhook's password, which the site made, has buttons to copy it and the webhook's URL, at March to Freeze AI's own address, and its \"i\" says how to set up the webhooks on Postmark.",
  );
  const help = await openBubble(card.getByRole("button", { name: keysCopy.help.keys["postmark-webhook"].name }));
  await expect(help.getByText(unmarked(keysCopy.help.keys["postmark-webhook"].steps[1]))).toBeVisible();
  await expect(card.getByRole("button", { name: keysCopy.help.copyPassword })).toBeVisible();
  await frame(page, "Where Postmark sends its webhooks");
});

test("An email to March to Freeze AI's Updates", async ({ page, flowDatabase }) => {
  story(
    "Staff at March to Freeze AI start a new broadcast. It can only be an email, as March to Freeze AI has no way to send texts, and its one list is Updates.",
  );
  addStaffAccountAt(flowDatabase, alliance, staffEmail(), ["supporters", "admin"]);
  await logInAsStaff(page, addressOf(alliance), staffEmail(), staffHref.newBroadcast);
  const channel = page.getByRole("radiogroup", { name: copy.consentChannel });
  await expect(channel.getByRole("radio")).toHaveCount(1);
  await channel.getByRole("radio", { name: copy.channels.email }).click();
  const lists = page.getByRole("group", { name: copy.facts.list });
  await frame(page, "New broadcast, by email alone");

  story(`Choosing Updates makes the draft: from March to Freeze AI at hello@${ALLIANCE_HOST}, signed with its name.`);
  await lists
    .getByRole("radio", { name: supportersCopy.supporters.filters.lists["updates-events"], exact: true })
    .click();
  await expect(page).toHaveURL(/\/staff\/supporters\/broadcasts\/\d+$/);
  await expect(page.getByText(`hello@${ALLIANCE_HOST}`).filter({ visible: true }).first()).toBeVisible();
  await frame(page, "The new email, from March to Freeze AI");

  story(
    "They write a subject and a line, and send themselves a test. Its foot says why it came, links to March to Freeze AI's contact preferences, and gives its postal address.",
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
  expect(email.From).toBe(`"March to Freeze AI" <hello@${ALLIANCE_HOST}>`);
  expect(email.TextBody).toContain(settingsCopy.postalAddress(alliance.name, alliance.email.postalAddress!));
  await emailFrame(page, email, "The test copy, with March to Freeze AI's address");

  story("Its Sent emails list the test copy.");
  await page.goto(`${addressOf(alliance)}${staffHref.sentEmails}`);
  await expect(page.getByText("March news").first()).toBeVisible();
  await frame(page, "March to Freeze AI's Sent emails");
});

test("Unsubscribing from March to Freeze AI's email", { tag: "@phone" }, async ({ page, flowDatabase }) => {
  story(
    "Dana follows the unsubscribe link in March to Freeze AI's March news. It opens March to Freeze AI's contact preferences, in its own look, with the button to unsubscribe from its Updates first.",
  );
  const path = danasCopy(flowDatabase);
  await page.goto(`${addressOf(alliance)}${path}`);
  await hydrated(page);
  const updates = settingsCopy.inSentence.newsletter(alliance.name);
  await expect(page.getByRole("heading", { name: settingsCopy.unsubscribe.title(updates) })).toBeVisible();
  await frame(page, "March to Freeze AI's contact preferences, from its email");

  story(
    "She unsubscribes. Below, its Updates are the only thing it sends her, now off by email, with nothing of PauseAI Global's or Stop everything.",
  );
  await page.getByRole("button", { name: settingsCopy.unsubscribe.button }).click();
  await expect(page.getByRole("heading", { name: settingsCopy.unsubscribe.done(updates) })).toBeVisible();
  const card = page.getByRole("group", { name: settingsCopy.topics.newsletter(alliance.name), exact: false });
  await expect(card.getByRole("checkbox", { name: settingsCopy.ways.email })).not.toBeChecked();
  await expect(page.getByText(settingsCopy.stopAll.title)).toHaveCount(0);
  await frame(page, "Unsubscribed from its Updates");
});

test("Asking March to Freeze AI for a link to your contact preferences", async ({ page, flowDatabase }) => {
  story(
    "Dana wants to change what March to Freeze AI emails her. On its own site she opens Contact preferences, gives her address, and passes the spam check.",
  );
  addSupportersAt(flowDatabase, alliance, [{ first: "Dana", last: "Treaty", email: DANA }]);
  await fakeTurnstile(page);
  await page.goto(`${addressOf(alliance)}/contact-preferences`);
  await hydrated(page);
  await page.getByRole("textbox", { name: settingsCopy.start.label }).fill(DANA);
  await page.getByRole("button", { name: settingsCopy.start.button }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(settingsCopy.sent.title);
  await frame(page, "The link is on its way");

  story(
    "The email comes from March to Freeze AI. Its link is to the march's own site, where it opens her contact preferences.",
  );
  // It goes after the page has answered, so it may not be there yet.
  const linkEmail = () =>
    newestEmail((one) => one.To === DANA && one.Subject === settingsCopy.linkEmail.subject(alliance.name));
  await expect.poll(linkEmail).toBeTruthy();
  const email = linkEmail()!;
  await emailFrame(page, email, "The email with the link");
  // Followed as it was emailed, address and all: only the address says whose page it opens.
  const link = /https?:\/\/\S+\/contact-preferences\/[\w-]+/.exec(email.TextBody)![0];
  expect(new URL(link).origin).toBe(addressOf(alliance));
  await page.goto(link);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(settingsCopy.settings.title);
  await frame(page, "Her contact preferences, at March to Freeze AI's own address");
});

test("March to Freeze AI's blocked addresses", async ({ page, flowDatabase }) => {
  story(
    "An email of March to Freeze AI's bounced off Dana's address, so it's blocked. Its staff see it in its own Blocked addresses, where they can unblock it.",
  );
  addSupportersAt(flowDatabase, alliance, [{ first: "Dana", last: "Treaty", email: DANA }]);
  const bounce = addRowTo(flowDatabase, "email_problems", {
    address: DANA,
    message_id: "treaty-bounce",
    kind: "hard",
    reason: "Unknown user",
    can_reset: true,
    details: { type: "HardBounce" },
    org_id: alliance.id,
  });
  addRowTo(flowDatabase, "email_blocks", { address: DANA, problem_id: bounce.id, org_id: alliance.id });
  addStaffAccountAt(flowDatabase, alliance, staffEmail(), ["supporters"]);
  await logInAsStaff(page, addressOf(alliance), staffEmail(), staffHref.blockedAddresses);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(shellCopy.nav.parts["supporters/blocked-addresses"]);
  await expect(page.getByText(DANA).first()).toBeVisible();
  await frame(page, "March to Freeze AI's blocked addresses");
});

test("March to Freeze AI's mailbox", async ({ page, flowDatabase }) => {
  story(
    `Someone logs in to March to Freeze AI's staff pages as its shared mailbox, hello@${ALLIANCE_HOST}, and opens Your account. It offers to connect the mailbox's Gmail.`,
  );
  const hello = `hello@${ALLIANCE_HOST}`;
  addStaffAccountAt(flowDatabase, alliance, hello, []);
  await logInAsStaff(page, addressOf(alliance), hello, staffHref.me);
  const gmail = emailCopy.gmail;
  await expect(page.getByRole("heading", { name: gmail.title })).toBeVisible();
  await frame(page, "Your account, with Connect Gmail");

  story("They connect it. The site now reads replies to March to Freeze AI's broadcasts from it.");
  await page.getByRole("link", { name: gmail.connect }).click();
  await expect(page.getByText(gmail.outcomes.connected)).toBeVisible();
  await expect(page.getByRole("heading", { name: gmail.connectedTitle })).toBeVisible();
  await frame(page, "Its Gmail, connected");

  story(
    `A PauseAI UK staff member working at March to Freeze AI opens Your account there. It has no Gmail, as only a ${ALLIANCE_HOST} mailbox connects there.`,
  );
  addStaffAccountAt(flowDatabase, alliance, staffEmail(), ["supporters/people"]);
  await logInAsStaff(page, addressOf(alliance), staffEmail(), staffHref.me);
  await expect(page.getByRole("heading", { level: 1, name: accountsCopy.me.title })).toBeVisible();
  await expect(page.getByRole("heading", { name: gmail.title })).toHaveCount(0);
  await frame(page, "Your account, with no Gmail");
});
