import { marchPlaceNames, marchPlacesCopy } from "@/lib/content/march-places";
import type { Page } from "@playwright/test";
import { emailSettingsCopy as copy } from "@/lib/content/email-settings";
import { marchSignupCopy } from "@/lib/content/pauseai-uk/march-signup";
import { runSql } from "@/scripts/fresh-database.mjs";
import { sql } from "../build";
import { newestEmail } from "./outbox-steps";
import { importCivicrm, importLuma } from "./supporter-steps";
import { fakeTurnstile } from "./turnstile-steps";
import { emailFrame } from "./email-frame";
import { BASE, expect, expectConsole, frame, story, test } from "./fixtures";
import { hydrated, inView, openBubble, reload } from "./settle";
import type { Section } from "./report/frames";
import { sentCopyToken } from "./broadcast-steps";
import { addRowTo } from "./rows";
import { flowId } from "./flow-id";

export const section: Section = { name: "Contact preferences", part: "Public site", order: 55 };

// The contact preferences page (/contact-preferences), on the fixture CiviCRM's UK
// chapter contacts and the fixture Luma calendar, each flow on its own
// database: asking for a link; changing what you get; Stop everything and
// Restart; an email's unsubscribe link, fresh and old; "No bulk emails",
// lifted; "Do not email", "Do not SMS" and "Do not phone"; a blocked
// address; someone who left PauseAI; a number given when joining, not to
// volunteer; a change that doesn't save; and the email
// to someone with "No bulk emails" who just ticked a box. A link is made in the
// flow's database with a token the flow knows, as an email would carry it.

const JANE = "jane.fixture@example.com";
const RHEA = "rhea.member@example.com";
const OWEN = "owen.member@example.com";
const KIT = "kit.member@example.com";
const SASHA = "sasha.chapter@example.com";
const TOM = "tom.seed@example.com";
const CASEY = "casey.chapter@example.com";
const ALEX = "alex.fixture@example.com";
const TOM_NUMBER = "+447700900456";
const ROBIN_NUMBER = "+447700900333";

/** A link to `address`'s settings, made `daysAgo`, with this flow's own token; its path. */
function link(database: string, address: string, daysAgo = 0): string {
  const token = `flow-${flowId(10)}-${address.split("@")[0].replace(/\W/g, "")}`;
  addRowTo(database, "preference_links", {
    token_hash: sql(`encode(sha256('${token}'::bytea), 'hex')`),
    address,
    created_at: sql(`now() - interval '${daysAgo} days'`),
    expires_at: sql(`now() - interval '${daysAgo} days' + interval '7 days'`),
  });
  return `/contact-preferences/${token}`;
}

/**
 * A copy of an events broadcast to `address`, sent `daysAgo`, under `topics`; its unsubscribe link's path. Written
 * as sending leaves one, as no flow's fixed clock reaches an email weeks old.
 */
function oldCopyLink(database: string, address: string, topics: string, daysAgo: number): string {
  const token = `flow-copy-${flowId(10)}`;
  const sentAt = sql(`now() - interval '${daysAgo} days'`);
  const mailing = addRowTo(database, "mailings", {
    title: "Events this month",
    subject: "Events this month",
    topic: "newsletter",
    filter: { list: "supporters", params: {} },
    body: { type: "doc", content: [] },
    created_by: "jo@pauseai.uk",
    sent_from: "hello@pauseai.uk",
    from_name: "PauseAI UK",
    due_at: sentAt,
    state: "sent",
  });
  addRowTo(database, "broadcast_messages", {
    mailing_id: mailing.id,
    supporter_id: sql(`(SELECT supporter_id FROM supporter_links WHERE matched_value = '${address}' LIMIT 1)`),
    address,
    status: "delivered",
    link_token_hash: sql(`encode(sha256(convert_to('${token}', 'UTF8')), 'hex')`),
    topics: topics.split(","),
    sent_at: sentAt,
  });
  return `/contact-preferences/m/${token}`;
}

/** Opens a settings page, settled. */
async function open(page: Page, path: string) {
  await page.goto(`${BASE}${path}`);
  await hydrated(page);
}

const topicCard = (page: Page, topic: "newsletter" | "events" | "volunteering") =>
  page.getByRole("group", { name: copy.topics[topic]("PauseAI UK"), exact: false });

/** Whether the flow runs on the phone, where the page folds why and PauseAI Global's emails. */
const onPhone = () => test.info().project.name === "phone";

/** Shows a topic's why, `words`: behind its "?" on a phone, under its boxes on a wide screen. */
async function showWhy(page: Page, topic: "newsletter" | "volunteering", words: string) {
  const card = topicCard(page, topic);
  if (onPhone()) await openBubble(card.getByRole("button", { name: copy.why.ask }));
  await expect(onPhone() ? card.getByText(words).first() : card.getByText(words).last()).toBeVisible();
}

test("Asking for a link to your contact preferences", { tag: "@phone" }, async ({ page, request }) => {
  story(
    "Someone wants to change what PauseAI UK emails them. They open Contact preferences, give their address, and pass the spam check.",
  );
  await importCivicrm(request, BASE);
  await fakeTurnstile(page);
  await open(page, "/contact-preferences");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(copy.start.title);
  await frame(page, "Asking for a link");
  // Kit, as no other flow emails Kit a link, so the newest such email is this flow's.
  await page.getByRole("textbox", { name: copy.start.label }).fill(KIT);
  await expect(page.getByRole("button", { name: copy.start.button })).toBeEnabled();
  await page.getByRole("button", { name: copy.start.button }).click();
  story("The page says a link is on its way if we have the address, without saying whether we do.");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(copy.sent.title);
  await frame(page, "The link is on its way");
  story("We have it, so the email comes, with the link.");
  // It goes after the page has answered, so it may not be there yet.
  const linkEmail = () => newestEmail((one) => one.To === KIT && one.Subject === copy.linkEmail.subject("PauseAI UK"));
  await expect.poll(linkEmail).toBeTruthy();
  const email = linkEmail()!;
  await emailFrame(page, email, "The email with the link");
  story("The link opens their settings.");
  const path = new URL(/https?:\/\/\S+\/contact-preferences\/[\w-]+/.exec(email.TextBody)![0]).pathname;
  await open(page, path);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(copy.settings.title);
  await frame(page, "Their contact preferences");
});

test("Changing what you get", async ({ page, request, flowDatabase }) => {
  story(
    "Jane opens her settings. She gets the newsletter by email, as she's a member of PauseAI UK, and events, as she follows our Luma calendar. Her number from Luma means she can choose texts too.",
  );
  await importCivicrm(request, BASE);
  await importLuma(request, BASE);
  await open(page, link(flowDatabase, JANE));
  await expect(topicCard(page, "newsletter").getByRole("checkbox", { name: copy.ways.email })).toBeChecked();
  await frame(page, "Jane's settings");
  if (onPhone()) {
    story("Each topic says why she gets it. On a phone, that's behind the “?” beside its name.");
    await openBubble(topicCard(page, "newsletter").getByRole("button", { name: copy.why.ask }));
    await expect(
      topicCard(page, "newsletter")
        .getByText(copy.why.reasons.member("", null, "PauseAI UK"))
        .first(),
    ).toBeVisible();
    await frame(page, "Why she gets the newsletter");
    await page.keyboard.press("Escape");
  }
  story("She turns the newsletter off by email, and volunteering on by text. Each saves as she changes it.");
  await topicCard(page, "newsletter").getByRole("checkbox", { name: copy.ways.email }).uncheck();
  await expect(topicCard(page, "newsletter").getByText(copy.settings.saved)).toBeVisible();
  await topicCard(page, "volunteering").getByRole("checkbox", { name: copy.ways.text }).check();
  await expect(topicCard(page, "volunteering").getByText(copy.settings.saved)).toBeVisible();
  await frame(page, "Saved");
  story("At the foot, what PauseAI Global sends, and how to stop everything.");
  await expect(page.getByText(copy.global.body, { exact: false })).toBeVisible();
  // Global's box at the window's top, just below the site's sticky header.
  const header = await page
    .locator("header")
    .first()
    .evaluate((bar) => bar.getBoundingClientRect().bottom);
  await inView(
    page
      .locator("section")
      .filter({ has: page.getByRole("heading", { name: copy.global.title }) })
      .last(),
    {
      at: "start",
      below: header + 16,
    },
  );
  await frame(page, "PauseAI Global's emails, and Stop everything", { window: true });
});

test("A change that doesn't save", { tag: "@phone" }, async ({ page, request, flowDatabase }) => {
  story("Jane opens her settings on a train, and loses her signal as she turns the newsletter off.");
  await importCivicrm(request, BASE);
  await open(page, link(flowDatabase, JANE));
  // The page's own address is where a box's change is sent: the request never arrives.
  const lost = "**/contact-preferences/**";
  expectConsole(/net::ERR_FAILED/);
  await page.route(lost, (route) => (route.request().method() === "POST" ? route.abort() : route.continue()));
  const newsletter = topicCard(page, "newsletter").getByRole("checkbox", { name: copy.ways.email });
  await newsletter.click();
  await expect(topicCard(page, "newsletter").getByText(copy.settings.failed)).toBeVisible();
  story("The page says it wasn't saved, and the box goes back to ticked, as that's what's saved.");
  await expect(newsletter).toBeChecked();
  await frame(page, "Told it wasn't saved");

  story("Her signal comes back. She unticks it again, and this time it saves.");
  await page.unroute(lost);
  await newsletter.click();
  await expect(topicCard(page, "newsletter").getByText(copy.settings.saved)).toBeVisible();
  await expect(newsletter).not.toBeChecked();
  await frame(page, "Saved");
});

test("Coming off our Luma calendar", async ({ page, request, flowDatabase }) => {
  story(
    "Alex is on our Luma calendar and nothing else. Their settings have PauseAI UK Updates by email ticked, as those emails go to everyone on the calendar, and a card for Luma's own messages.",
  );
  await importLuma(request, BASE);
  await open(page, link(flowDatabase, ALEX));
  const luma = topicCard(page, "events").getByRole("checkbox", { name: copy.lumaBox });
  await expect(luma).toBeChecked();
  await expect(topicCard(page, "newsletter").getByRole("checkbox", { name: copy.ways.email })).toBeChecked();
  await frame(page, "Alex's settings");
  story(
    "Alex unticks Luma's box, which takes them off the calendar. Only Luma can put them back on, so the box locks and says how. Updates stays ticked: it's now a yes of Alex's own.",
  );
  await luma.uncheck();
  await expect(topicCard(page, "events").getByText(copy.settings.saved)).toBeVisible();
  await expect(luma).toBeDisabled();
  await expect(topicCard(page, "events").getByText(copy.lumaOff.body)).toBeVisible();
  await expect(topicCard(page, "newsletter").getByRole("checkbox", { name: copy.ways.email })).toBeChecked();
  await inView(topicCard(page, "events"));
  await frame(page, "Off the Luma calendar, its box locked", { window: true });
});

test("Stopping everything, and restarting", async ({ page, request, flowDatabase }) => {
  story(
    "Sasha wants nothing more from PauseAI. Stop everything stops our newsletters, events and volunteering, by email, text and phone, and PauseAI Global's bulk email too, which goes to PauseAI Global.",
  );
  await importCivicrm(request, BASE);
  await open(page, link(flowDatabase, SASHA));
  await frame(page, "Sasha's settings");
  await page.getByRole("button", { name: copy.stopAll.button }).click();
  await expect(page.getByRole("heading", { name: copy.stopped.title })).toBeVisible();
  await frame(page, "Everything stopped");
  story("She changes her mind. Restarting undoes all that Stop everything did, texts and calls too.");
  await page.getByRole("button", { name: copy.stopped.button }).click();
  await expect(page.getByRole("heading", { name: copy.stopped.title })).toHaveCount(0);
  await frame(page, "Restarted");
});

test("“Do not SMS” and “Do not phone”", async ({ page, request, flowDatabase }) => {
  story(
    "Tom asked PauseAI Global never to text or phone his number. His text and call boxes are locked, and the page says only PauseAI Global can change that.",
  );
  await importCivicrm(request, BASE);
  runSql(flowDatabase, `UPDATE civicrm_contacts SET do_not_sms = true WHERE email = '${TOM}'`);
  await open(page, link(flowDatabase, TOM));
  await expect(page.getByRole("heading", { name: copy.doNotTextOrCall.title })).toBeVisible();
  await frame(page, "Texts and calls locked");
  story(
    "He opens the page for his number alone, as the answer to a stop links to it. Each topic says why: he asked never to be texted.",
  );
  await open(page, link(flowDatabase, TOM_NUMBER));
  await showWhy(page, "volunteering", copy.why.reasons["do-not-sms"]());
  await frame(page, "His number's page");
});

test("Someone who has left PauseAI", async ({ page, request, flowDatabase }) => {
  story("Owen is no longer among the contacts PauseAI Global shares with us. His page says why we send him nothing.");
  await importCivicrm(request, BASE);
  runSql(flowDatabase, `UPDATE civicrm_contacts SET gone_at = now() WHERE email = '${OWEN}'`);
  await open(page, link(flowDatabase, OWEN));
  await showWhy(page, "newsletter", copy.why.reasons.left());
  await frame(page, "Owen's settings, after he left");
});

test("A number given when joining, not to volunteer", async ({ page, request, flowDatabase }) => {
  story(
    "Robin gave their number when joining PauseAI, to keep informed rather than to volunteer. The page for that number says why volunteering texts and calls are off.",
  );
  await importCivicrm(request, BASE);
  await open(page, link(flowDatabase, ROBIN_NUMBER));
  await showWhy(page, "volunteering", copy.why.reasons["not-volunteer"]());
  await frame(page, "Robin's number's page");
});

test("An address we can't email", async ({ page, request, flowDatabase }) => {
  story("CiviCRM has Casey's address on hold, as emails to it bounced. We send it nothing more, and the page says so.");
  await importCivicrm(request, BASE);
  await open(page, link(flowDatabase, CASEY));
  await expect(page.getByRole("heading", { name: copy.blocked.title })).toBeVisible();
  await frame(page, "Emails to it blocked");
});

test("An email's unsubscribe link", { tag: "@phone" }, async ({ page, request, flowDatabase }) => {
  story(
    "Jane presses Unsubscribe at the foot of today's newsletter. The page opens with one button: following a link changes nothing, as mail scanners follow links nobody clicked.",
  );
  await importCivicrm(request, BASE);
  await importLuma(request, BASE);
  const token = await sentCopyToken(request, flowDatabase, "Events this month", "newsletter", JANE);
  await open(page, `/contact-preferences/m/${token}`);
  await expect(
    page.getByRole("heading", { name: copy.unsubscribe.title(copy.inSentence.newsletter("PauseAI UK")) }),
  ).toBeVisible();
  await frame(page, "One button");
  story("She presses it. The page says what stopped, and that she can choose what else she gets below.");
  await page.getByRole("button", { name: copy.unsubscribe.button }).click();
  await expect(
    page.getByRole("heading", { name: copy.unsubscribe.done(copy.inSentence.newsletter("PauseAI UK")) }),
  ).toBeVisible();
  await frame(page, "Unsubscribed");
  story(
    "Later she opens the email's link again. She no longer gets the newsletter, so the page says that, with no button.",
  );
  await reload(page);
  await hydrated(page);
  const off = page.getByRole("heading", { name: copy.unsubscribe.off(copy.inSentence.newsletter("PauseAI UK")) });
  await expect(off).toBeVisible();
  await frame(page, "The link opened again");
  story("She turns volunteering on by text. The box at the top goes, as what it says may no longer be so.");
  await topicCard(page, "volunteering").getByRole("checkbox", { name: copy.ways.text }).check();
  await expect(topicCard(page, "volunteering").getByText(copy.settings.saved)).toBeVisible();
  await expect(off).toHaveCount(0);
  await frame(page, "The box gone after a change");
});

test("An old email's unsubscribe link", async ({ page, request, flowDatabase }) => {
  story(
    "An email from two months ago: its button still unsubscribes, but the rest of the page needs a fresh link, emailed to the address.",
  );
  await importCivicrm(request, BASE);
  await open(page, oldCopyLink(flowDatabase, JANE, "newsletter", 60));
  await expect(page.getByRole("heading", { name: copy.pageExpired.title })).toBeVisible();
  await frame(page, "The button, and an offer of a fresh link");
  await page.getByRole("button", { name: copy.expired.button }).click();
  await expect(page.getByText(copy.expired.sent)).toBeVisible();
  await frame(page, "A fresh link sent");
});

test("A link that's run out", async ({ page, request, flowDatabase }) => {
  story("A link asked for ten days ago has run out. The page offers a new one.");
  await importCivicrm(request, BASE);
  await open(page, link(flowDatabase, OWEN, 10));
  await expect(page.getByRole("heading", { name: copy.expired.title })).toBeVisible();
  await frame(page, "A link run out");
  story("They ask for a new one, which goes to the address the old link was for.");
  await page.getByRole("button", { name: copy.expired.button }).click();
  await expect(page.getByText(copy.expired.sent)).toBeVisible();
  await frame(page, "A new link on its way");
});

test("“No bulk emails”, lifted", { tag: "@phone" }, async ({ page, request, flowDatabase }) => {
  story(
    "Rhea set “No bulk emails” with PauseAI Global, so none of our newsletters or event emails reach her. Her page says so, and how to lift it, which turns PauseAI Global's back on too.",
  );
  await importCivicrm(request, BASE);
  await open(page, link(flowDatabase, RHEA));
  await expect(page.getByRole("heading", { name: copy.noBulk.title })).toBeVisible();
  await frame(page, "“No bulk emails”");
  story("She lifts it. The page shows her choices, with nothing on yet but what she said yes to before.");
  await page.getByRole("button", { name: copy.noBulk.button }).click();
  await expect(page.getByRole("heading", { name: copy.noBulk.title })).toHaveCount(0);
  await frame(page, "Lifted");
});

test("“Do not email”", async ({ page, request, flowDatabase }) => {
  story("Owen asked PauseAI never to email him. Only PauseAI Global can change that, and the page says so.");
  await importCivicrm(request, BASE);
  runSql(flowDatabase, `UPDATE civicrm_contacts SET do_not_email = true WHERE email = '${OWEN}'`);
  await open(page, link(flowDatabase, OWEN));
  await expect(page.getByRole("heading", { name: copy.doNotEmail.title })).toBeVisible();
  await frame(page, "“Do not email”");
});

test("Signing up with “No bulk emails”", { tag: "@phone" }, async ({ page, request }) => {
  story(
    "Rhea, who has “No bulk emails”, signs up for the march and ticks the box to hear from us. That box can't get past “No bulk emails”, so we email her once, saying what happened and how to settle it.",
  );
  await importCivicrm(request, BASE);
  await page.goto(`${BASE}/demonstrations/march-to-freeze-ai-mar-27`);
  await hydrated(page);
  await page.getByRole("link", { name: `${marchPlaceNames.london} ${marchPlacesCopy.register}` }).click();
  await page.getByLabel(marchSignupCopy.form.name).fill("Rhea Member");
  await page.getByLabel(marchSignupCopy.form.email).fill(RHEA);
  await page.getByLabel(marchSignupCopy.form.consent).check();
  await page.getByRole("button", { name: marchSignupCopy.form.submit, exact: true }).click();
  await expect(page.getByText(RHEA)).toBeVisible();
  const email = newestEmail((one) => one.To === RHEA && one.Subject === copy.bulkNotice.subject("PauseAI UK"))!;
  await emailFrame(page, email, "The email to Rhea");
});
