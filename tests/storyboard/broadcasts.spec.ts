import { staffHref } from "@/lib/staff-links";
import { readFileSync } from "node:fs";
import { PROVIDERS, TEXT_PROVIDERS } from "@/lib/providers";
import { join } from "node:path";
import type { APIRequestContext, Page } from "@playwright/test";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import { emailSettingsCopy as settingsCopy } from "@/lib/content/email-settings";
import { SENDING_DAYS } from "@/lib/broadcasts/days";
import { GMAIL_DAILY_LIMIT } from "@/lib/email/gmail-connect";
import { runSql } from "@/scripts/fresh-database.mjs";
import { sql, type Row } from "../build";
import { connectGmail, fixtureReply } from "./gmail-steps";
import { readInbox } from "./letters-inbox-steps";
import { deliverToGmail } from "@/lib/server/fixtures/letters-inbox";
import { FIXTURE_NOW } from "@/lib/server/fixtures/fixture-env.mjs";
import { LETTERS_INBOX_DIR } from "../checkout.mjs";
import { addStaffAccount, logInAsStaff, openWatching, watchedBy, WITH_SUPPORTERS } from "./login-steps";
import { newestEmail } from "./outbox-steps";
import { chooseDay } from "./date-steps";
import { importCivicrm, importFromLuma, importLuma, lumaEvent, lumaGuest } from "./supporter-steps";
import { caretAtEnd, caretAtStart, caretInEmpty } from "./editor-steps";
import { emailFrame } from "./email-frame";
import { holdActions } from "./loading-steps";
import { hydrated, inView, openBubble, openGroup, reload, showTip, press } from "./settle";
import { BASE, expect, expectConsole, frame, story, test } from "./fixtures";
import { newestText, OUR_CHAT, shownText, templateSent, textFrame } from "./whatsapp-steps";
import type { Section } from "./report/frames";
import { addRowTo } from "./rows";
import { importPoliticians } from "./politician-steps";
import {
  messageFrom,
  numberDowngraded,
  templateQuality,
  postWhatsAppWebhook,
  reactionFrom,
  statusOf,
  templateStatus,
} from "../whatsapp-webhooks";
import { supportersCopy } from "@/app/(staff)/staff/_components/supporters/copy";
import { mailingsCopy } from "@/app/(staff)/staff/_components/mailings/copy";
import { lettersCopy } from "@/app/(staff)/staff/_components/letters/copy";
import { broadcastsCopy } from "@/lib/broadcasts/copy";
import { HAS_MP, registeredFor } from "@/lib/broadcasts/broadcasts";
import { asksCopy } from "@/lib/asks/copy";
import { politiciansCopy } from "@/lib/politicians/copy";
import { exampleCampaigns } from "@/app/(sites)/pauseai-uk/(site)/campaigns/_components/campaigns.examples";
import { emailCopy } from "@/lib/email/copy";
import { notificationsCopy } from "@/app/(staff)/staff/_components/notifications/copy";
import { shellCopy } from "@/app/(staff)/staff/_components/shell/copy";
import { everyStrip } from "./strip-steps";
import { ADMIN } from "./staff-inboxes";
import { flowId } from "./flow-id";

export const section: Section = { name: "Broadcasts to supporters", part: "Staff pages", order: 45 };

// Broadcasts to supporters: started from the supporters list's Consent filter,
// by email or text; a text on a WhatsApp approved template, or on new words
// sent for approval, which WhatsApp's webhook approves or rejects; who it's to
// changed from the list; the pages of those sent, and each copy's, made in the
// database as scheduling and sending would make them; and a text sent by the
// fake WhatsApp, with what its webhook then brings: delivery, a reply, a stop.

const copy = broadcastsCopy.broadcastPages;
const watching = notificationsCopy.watching;

/** A text's versions' tabs, in Write: When has tabs of its own. */
const versionTabs = (page: Page) => page.getByRole("region", { name: copy.sections.write }).getByRole("tab");
/** A staff member who answers texts, and watches what they will. */
const SAM = "sam@pauseai.uk";
const stateWords = lettersCopy.copyStates;
const mailingCopy = mailingsCopy.mailingPages;
/** The Consent filter on Updates + Luma, by email or by text. */
const EMAIL = "contact=email%3Anewsletter%3Ayes%20email%3Aevents%3Ayes";
const TEXT = "contact=text%3Anewsletter%3Ayes%20text%3Aevents%3Ayes";
/** How many of the fixture's supporters each filter finds. */
const EMAILABLE = 3;
/** Where an email to supporters is from, whose connected Gmail sends it. */
const HELLO = "hello@pauseai.uk";
const TEXTABLE = 1;
/** And how many it finds once CiviCRM's members are imported too. */
const TEXTABLE_MEMBERS = 4;
/** A message's words, of one paragraph of `content`. */
const paragraph = (...content: object[]) => ({ type: "doc", content: [{ type: "paragraph", content }] });
/** "Hi {firstName}, " and `words`. */
const hi = (words: string) =>
  paragraph(
    { type: "text", text: "Hi " },
    { type: "field", attrs: { field: "firstName" } },
    { type: "text", text: `, ${words}` },
  );
const WORDS = hi("the march meets at 11:00 at Parliament Square.");

/** This flow's own staff address: flows run alongside each other, and share the outbox. */
const staffEmail = () => `msg-${flowId()}@pauseai.uk`;

async function logIn(page: Page, database: string) {
  addStaffAccount(database, staffEmail(), WITH_SUPPORTERS);
  return logInAsStaff(page, BASE, staffEmail());
}

/**
 * Makes `change` to the draft, and waits for it to be saved. The pill turns
 * to Saving with the change, perhaps before `change` returns, so the page is
 * watching for it before the change is begun, then Saved after it. A save still going from
 * the step before finishes first: the pill would say Saving all through,
 * and never be seen to turn to it.
 */
async function savedAfter(page: Page, change: () => Promise<unknown>) {
  await expect(page.getByRole("status").first()).not.toHaveText(mailingCopy.savePill.saving);
  const saving = await page.evaluateHandle(
    (words) => ({
      seen: new Promise<void>((done) => {
        const now = () => document.querySelector('[role="status"]')?.textContent === words;
        const watch = new MutationObserver(() => {
          if (!now()) return;
          watch.disconnect();
          done();
        });
        watch.observe(document.body, { subtree: true, childList: true, characterData: true });
      }),
    }),
    mailingCopy.savePill.saving,
  );
  await change();
  await saving.evaluate(({ seen }) => seen);
  await expect(page.getByRole("status").first()).toHaveText(mailingCopy.savePill.saved);
}

/** Starts a broadcast from the supporters list, with these filters, and opens the writer. */
/** The template dropdown, named with its choice. */
const templateBox = (page: Page) => page.getByRole("button", { name: new RegExp(`^${copy.templateLabel}: `) });

/** Chooses `name` in the template dropdown: a template, or New template. */
async function chooseTemplate(page: Page, name: string) {
  await templateBox(page).click();
  await page.getByRole("button", { name, exact: true }).click();
}

async function startFromList(page: Page, filters: string, n: number) {
  await page.goto(`${BASE}${staffHref.supporters}?${filters}`);
  await page.getByRole("button", { name: copy.broadcastButton(n) }).click();
  await expect(page).toHaveURL(/\/staff\/supporters\/broadcasts\/\d+$/);
}

/**
 * Templates WhatsApp has approved, each of one variant with its own words,
 * named as they will be: most by staff, and one made in WhatsApp Manager,
 * named as Meta names them.
 */
function addTemplates(database: string) {
  const templates: [name: string, words: string, by: string | null][] = [
    [
      "The march meets at 11:00 at Parliament Square.",
      "the march meets at 11:00 at Parliament Square. Look for the orange flags.",
      "jo@pauseai.uk",
    ],
    ["PauseCon room change", "PauseCon has moved to the Main Hall. Doors still open at 09:30.", "sam@pauseai.uk"],
    ["Our next event is on Saturday.", "our next event is on Saturday. Hope to see you there.", "jo@pauseai.uk"],
    ["Local group meetup", "your local group meets on Thursday. Everyone is welcome.", "jo@pauseai.uk"],
    ["write_to_your_mp", "the AI bill has its second reading next week. Could you write to your MP?", null],
    ["Thank you for coming.", "thank you for coming. Here is what happens next.", "sam@pauseai.uk"],
  ];
  templates.forEach(([name, words, by], n) => {
    const variant = addRowTo(database, "whatsapp_template_variants", {
      name,
      body: hi(words),
      created_by: by,
      approved_at: sql(`'2026-10-01T10:00:00Z'::timestamptz - ${n + 1} * interval '1 day'`),
      footer: TEXT_PROVIDERS.whatsapp.stopLine,
    });
    addRowTo(database, "whatsapp_templates", { name, default_variant_id: variant.id, created_by: by });
  });
}

/**
 * A broadcast Jo scheduled that the sending job sent, from hello@'s Gmail or
 * by WhatsApp, to everyone on its list, as the Luma and CiviCRM imports
 * found them; a text's first copy delivered and read, as WhatsApp's webhooks
 * then say, and its second failed. Returns its ID and the first's copy.
 */
async function sentBroadcast(
  request: APIRequestContext,
  database: string,
  channel: "email" | "text",
  title: string,
): Promise<{ id: string; copy: string }> {
  await importCivicrm(request, BASE);
  if (channel === "email") connectGmail(database, HELLO);
  const id =
    channel === "email" ? addDue(database, title, "jo@pauseai.uk") : addDueText(database, title, "jo@pauseai.uk");
  await runSending(request);
  const copies = runSql(
    database,
    `SELECT c.id || '|' || c.address || '|' || coalesce((SELECT s.message_id FROM sends s WHERE s.broadcast_message_id = c.id AND s.outcome = 'sent' ORDER BY s.at DESC LIMIT 1), '') FROM broadcast_messages c
     WHERE c.mailing_id = ${id} ORDER BY c.id`,
  ).map((line) => line.split("|"));
  if (channel === "text") {
    const [first, second] = copies;
    const number = (copy: string[]) => copy[1].replace(/^\+/, "");
    await postWhatsAppWebhook(request, BASE, statusOf(first[2], number(first), "delivered"));
    await postWhatsAppWebhook(request, BASE, statusOf(first[2], number(first), "read", 20));
    if (second?.[2]) {
      const error = { code: 131049, title: "This message was not delivered to maintain healthy ecosystem engagement." };
      await postWhatsAppWebhook(request, BASE, statusOf(second[2], number(second), "failed", 2, error));
    }
  }
  return { id, copy: copies[0][0] };
}

/**
 * People 1 to `n`, at person<n>@example.com, each registered on Luma for a
 * march, which the import copies and links to a supporter: whom a flow's
 * copies, written as sending leaves them, go to.
 */
async function peopleOnLuma(request: APIRequestContext, database: string, n: number) {
  const guests = Array.from({ length: n }, (_, i) =>
    lumaGuest(
      "evt-leeds-march",
      { name: `Person ${i + 1}`, email: `person${i + 1}@example.com` },
      "2026-10-01T10:00:00Z",
    ),
  );
  await importFromLuma(request, database, [
    lumaEvent("evt-leeds-march", "Leeds march", "2026-10-24T11:00:00Z", { city: "Leeds" }, { guests }),
  ]);
}

/**
 * A reply to copy `copy` of an email broadcast, `file` of
 * lib/server/fixtures/letter-replies/, arriving in hello@'s Gmail, which the
 * hourly read then keeps; its Gmail was connected to send it.
 */
async function replyToCopy(request: APIRequestContext, database: string, copy: string, file: string) {
  const [sent, address] = runSql(
    database,
    `SELECT rfc_message_id, address FROM broadcast_messages WHERE id = ${copy}`,
  )[0].split("\t");
  // From the address the copy went to.
  const reply = fixtureReply(file, HELLO, sent).replace(/^From: .*$/m, `From: ${address}`);
  deliverToGmail(HELLO, reply, { scope: database, dir: LETTERS_INBOX_DIR });
  await readInbox(request);
}

test("New broadcast, from the Broadcasts page", async ({ page, request, flowDatabase }) => {
  story("Staff open the Broadcasts page. New broadcast, at its top right, starts one.");
  await importLuma(request, BASE);
  await logIn(page, flowDatabase);
  await page.goto(`${BASE}${staffHref.broadcasts}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(copy.title);
  await frame(page, "The Broadcasts page, with New broadcast");
  story(
    "It opens the writer, asking first which Consent it goes under: by email or by text, then which list. The rest is there, greyed, till one's chosen.",
  );
  await page.getByRole("link", { name: copy.newBroadcast }).click();
  await expect(page).toHaveURL(`${BASE}${staffHref.newBroadcast}`);
  const channel = page.getByRole("radiogroup", { name: copy.consentChannel });
  const lists = page.getByRole("group", { name: copy.facts.list });
  await expect(lists).toHaveCount(0);
  await frame(page, "New broadcast, email or text to choose");
  story("Text shows the lists by text, and the greyed writer below becomes a text's.");
  await channel.getByRole("radio", { name: copy.channels.text }).click();
  await expect(lists.getByRole("radio")).toHaveCount(4);
  await frame(page, "The lists by text, and a text's writer");
  story("Email does the same by email.");
  await channel.getByRole("radio", { name: copy.channels.email }).click();
  await expect(lists.getByRole("radio")).toHaveCount(4);
  await frame(page, "The lists by email, and an email's writer");
  story("Choosing one makes the draft, to everyone on the list. Change who can narrow them, but needn't.");
  await lists
    .getByRole("radio", { name: supportersCopy.supporters.filters.lists["updates-luma"], exact: true })
    .click();
  await expect(page).toHaveURL(/\/staff\/supporters\/broadcasts\/\d+$/);
  await expect(page.getByText(copy.everyoneOnList, { exact: true })).toBeVisible();
  await expect(page.getByText(copy.willGet(EMAILABLE, "email"))).toBeVisible();
  await frame(page, "The new email, to everyone on the list");
  story(
    "With nothing written yet, Text shows a text's form instead, greyed till a Consent by text is chosen. Email goes back to the draft as it was.",
  );
  await channel.getByRole("radio", { name: copy.channels.text }).click();
  await expect(page.getByText(copy.problems["no-consent"])).toBeVisible();
  await frame(page, "The draft switched to Text, greyed till a Consent is chosen");
  await channel.getByRole("radio", { name: copy.channels.email }).click();
  await expect(page.getByText(copy.problems["no-consent"])).toHaveCount(0);
  story(
    "Its Consent can change while it's a draft, but, once it has words, only by email. Another list takes the place of the one it had.",
  );
  await lists.getByRole("radio", { name: supportersCopy.supporters.filters.lists.updates, exact: true }).click();
  await expect(
    lists.getByRole("radio", { name: supportersCopy.supporters.filters.lists.updates, exact: true }),
  ).toBeChecked();
  // The list's count is worked out afresh, and the draft saved, after the click: the frame waits for both.
  await expect(page.getByText(copy.counting)).toHaveCount(0);
  await expect(page.getByText(mailingCopy.savePill.calculating)).toHaveCount(0);
  await frame(page, "To Updates in place of including Luma");
  story("What's written after the change is saved, as anything written is.");
  await savedAfter(page, () => page.getByLabel(copy.subject).fill("This month's news"));
  await expect(page.getByText(mailingCopy.saveStates.conflict)).toHaveCount(0);
  await frame(page, "Written after the change, and saved", { window: true });
});

test("A broadcast by email", async ({ page, request, flowDatabase }) => {
  story(
    "A broadcast can start from the supporters list too. With the Consent filter on those who can be emailed, answered yes, there's a button, counting who it finds.",
  );
  await importLuma(request, BASE);
  connectGmail(flowDatabase, HELLO);
  await logIn(page, flowDatabase);
  await page.goto(`${BASE}${staffHref.supporters}?${EMAIL}`);
  await expect(page.getByRole("button", { name: copy.broadcastButton(EMAILABLE) })).toBeVisible();
  await frame(page, "The list, ready to broadcast");
  story(
    "It makes a draft to them and opens the writer: by email, from hello@, sent by Postmark, which has no daily limit.",
  );
  await page.getByRole("button", { name: copy.broadcastButton(EMAILABLE) }).click();
  await expect(page).toHaveURL(/\/staff\/supporters\/broadcasts\/\d+$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(copy.newTitle.email);
  await expect(page.getByText(copy.provider.noLimit(PROVIDERS.postmark.words.name))).toBeVisible();
  await frame(page, "The new email");
  story("It could go by hello@'s Gmail instead, which says how many more emails it can send today.");
  const account = page.getByLabel(copy.fromAccount, { exact: false });
  await savedAfter(page, () => account.selectOption("gmail"));
  await expect(page.getByText(copy.provider.room(HELLO, GMAIL_DAILY_LIMIT, 1), { exact: false })).toBeVisible();
  await frame(page, "By hello@'s Gmail");
  await savedAfter(page, () => account.selectOption("postmark"));
  story("They write a subject and a line, and the preview shows it as one supporter will get it.");
  await page.getByLabel(copy.subject).fill("Events near you this month");
  const words = page.getByRole("textbox", { name: copy.emailLabel });
  // On the empty line under the greeting, above the signature.
  await caretInEmpty(words, 1);
  await savedAfter(page, () => page.keyboard.type("See you at the march."));
  const preview = page.getByRole("region", { name: copy.sections.preview });
  await expect(preview.getByText("See you at the march.")).toBeVisible();
  await inView(preview.getByRole("button", { name: copy.sendTest }));
  await frame(page, "The email and its preview", { window: true });
  story("The preview is of someone made up. A case button shows them without a first name, so with the fallback.");
  const noName = preview.getByRole("button", { name: copy.previewCases["has:firstName"] });
  await expect(noName).toHaveAttribute("aria-pressed", "true");
  await noName.click();
  await expect(noName).toHaveAttribute("aria-pressed", "false");
  // A save still under way shows in the pill: it's back at Saved before the picture.
  await expect(page.getByRole("status").first()).toHaveText(mailingCopy.savePill.saved);
  await frame(page, "The preview, for someone with no first name", { window: true });
  await noName.click();
  story("Send test sends them a copy, by Postmark too, as that supporter would get it.");
  await preview.getByRole("button", { name: copy.sendTest }).click();
  await expect(preview.getByText(copy.testSent(staffEmail()))).toBeVisible();
  const email = newestEmail((one) => one.To.includes(`<${staffEmail()}>`))!;
  expect(email.Subject).toBe("Events near you this month");
  await emailFrame(page, email, "The test copy");
  story("They pick 14:03, and see what it'll send and cost, then schedule it.");
  await savedAfter(page, () => page.getByLabel(mailingCopy.hour, { exact: false }).selectOption("14"));
  const send = page.getByRole("region", { name: copy.sections.send });
  await inView(send);
  await frame(page, "What will go, and what it costs", { window: true });
  await send.getByRole("button", { name: copy.schedule(EMAILABLE, "email") }).click();
  await expect(page.getByRole("button", { name: mailingCopy.unschedule })).toBeVisible();
  await frame(page, "The email, scheduled");
  story("It's in the list of broadcasts, under Scheduled.");
  await page.goto(`${BASE}${staffHref.broadcasts}`);
  await expect(page.getByRole("link", { name: "Events near you this month" })).toBeVisible();
  await frame(page, "The list of broadcasts");
  story("Unschedule makes it a draft again.");
  await page.getByRole("link", { name: "Events near you this month" }).click();
  await press(page.getByRole("button", { name: mailingCopy.unschedule }));
  await expect(page.getByLabel(copy.subject)).toHaveValue("Events near you this month");
  await frame(page, "A draft again");
});

test("An email asking readers to write to their MP", async ({ page, request, flowDatabase }) => {
  story(
    "An email asks its readers to write to their own MP. The fields about their MP have nothing to fall back on, so they go only to those whose postcode finds one.",
  );
  await importLuma(request, BASE);
  await logIn(page, flowDatabase);
  await startFromList(page, EMAIL, EMAILABLE);
  await page.getByLabel(copy.subject).fill("Write to your MP");
  const words = page.getByRole("textbox", { name: copy.emailLabel });
  await caretInEmpty(words, 1);
  await page.keyboard.type("Could you write to ");
  await page.getByRole("button", { name: politiciansCopy.mpNameField, exact: true }).click();
  // Back in the email, as putting a field in leaves the cursor after it, before typing on.
  await expect(words).toBeFocused();
  // Saved before the frame, so its pill says so rather than however far the save has got: the field's save first,
  // so the typing's starts from a saved draft, then the typing's.
  await expect(page.getByRole("status").first()).toHaveText(mailingCopy.savePill.saved);
  await savedAfter(page, () => page.keyboard.type(" about the bill? "));
  story("The link is one lozenge for every campaign, whose menu picks which.");
  await page.getByRole("button", { name: copy.mpFieldWords.linkGroup }).click();
  await expect(page.getByRole("menuitem", { name: exampleCampaigns[1].title })).toBeVisible();
  await frame(page, "The campaigns a link can be for", { window: true });
  await savedAfter(page, () => page.getByRole("menuitem", { name: exampleCampaigns[1].title }).click());
  story("Some of those it goes to have no MP we know of, so it can't be scheduled as it is. The preview says why.");
  const preview = page.getByRole("region", { name: copy.sections.preview });
  const problem = preview.getByText(copy.problems["mp-field-without-mp"]);
  await expect(problem).toBeVisible();
  await inView(problem);
  await frame(page, "Not for those with no MP", { window: true });
  story("They put the ask in a part only for those who have an MP.");
  await words.getByText("Could you write to").click();
  await openBubble(page.getByRole("button", { name: mailingsCopy.mailingEditor.addOnlyFor }));
  const forThoseWithAnMp = page
    .getByRole("group", { name: mailingsCopy.mailingEditor.onlyTitle })
    .getByRole("button", { name: new RegExp(`^${copy.conditions.hasMp}`) });
  await expect(forThoseWithAnMp).toBeVisible();
  await frame(page, "Who the part can be for", { window: true });
  await savedAfter(page, () => forThoseWithAnMp.click());
  await expect(problem).toHaveCount(0);
  await inView(words);
  await frame(page, "The ask, only for those with an MP", { window: true });
  story(
    "The preview's made-up reader has a made-up MP, and a link to the campaign. Without an MP, the ask isn't there.",
  );
  await expect(preview.getByText("Could you write to Sam Taylor about the bill?", { exact: false })).toBeVisible();
  await inView(preview);
  await frame(page, "The preview, for someone with an MP", { window: true });
  const hasMp = preview.getByRole("button", { name: copy.previewCases[HAS_MP]! });
  await hasMp.click();
  await expect(hasMp).toHaveAttribute("aria-pressed", "false");
  await expect(preview.getByText("Could you write to", { exact: false })).toHaveCount(0);
  await frame(page, "The preview, for someone without one", { window: true });
});

test("An email to those with an MP", async ({ page, request, flowDatabase }) => {
  story(
    "An email goes only to those with an MP, by the list's MP filter. Everyone it can ever go to has one, so a field about their MP can go anywhere in it.",
  );
  // Someone who signed up with a postcode in Manchester Central, whose MP the politicians sync brought, and said yes
  // to updates by email.
  addRowTo(flowDatabase, "form_entries", {
    form: "web-form",
    name: "Alex Example",
    email: "alex.example@example.com",
    postcode: "M1 1AE",
    contact_consent: true,
  });
  await importLuma(request, BASE);
  await importPoliticians(request, BASE, flowDatabase);
  await logIn(page, flowDatabase);
  await startFromList(page, `${EMAIL}&mp=any`, 2);
  await expect(page).toHaveURL(/\/staff\/supporters\/broadcasts\/\d+$/);
  await page.getByLabel(copy.subject).fill("Write to your MP");
  const words = page.getByRole("textbox", { name: copy.emailLabel });
  await caretInEmpty(words, 1);
  await page.keyboard.type("Could you write to ");
  await page.getByRole("button", { name: politiciansCopy.mpNameField, exact: true }).click();
  await expect(words).toBeFocused();
  await expect(page.getByRole("status").first()).toHaveText(mailingCopy.savePill.saved);
  await savedAfter(page, () => page.keyboard.type(" about the bill?"));
  story("The preview has no reader without an MP to show, and nothing stops it being scheduled.");
  const preview = page.getByRole("region", { name: copy.sections.preview });
  await expect(preview.getByText("Could you write to Sam Taylor about the bill?", { exact: false })).toBeVisible();
  await expect(preview.getByRole("button", { name: copy.previewCases[HAS_MP]! })).toHaveCount(0);
  await expect(page.getByText(copy.problems["mp-field-without-mp"])).toHaveCount(0);
  await inView(preview);
  await frame(page, "The preview, everyone with an MP", { window: true });
});

test("An email for those whose MP hasn't signed", async ({ page, request, flowDatabase }) => {
  const letter = "Frontier AI letter to the Prime Minister";
  const signed = asksCopy.statuses.signed;
  story(
    "An email asks readers whose MP hasn't signed the Frontier AI letter to ask them to. A part can depend on where the reader's MP stands on an ask.",
  );
  await importLuma(request, BASE);
  await logIn(page, flowDatabase);
  await startFromList(page, EMAIL, EMAILABLE);
  await page.getByLabel(copy.subject).fill("The Frontier AI letter");
  const words = page.getByRole("textbox", { name: copy.emailLabel });
  await caretInEmpty(words, 1);
  await savedAfter(page, () => page.keyboard.type("Could you ask your MP to sign the letter?"));
  story(
    "Everyone except… has a row for where the reader's MP stands on an ask, which opens to the asks. Opening one shows the choices the politicians list offers for it, set in under one another.",
  );
  await openBubble(page.getByRole("button", { name: mailingsCopy.mailingEditor.except }));
  const menu = page.getByRole("group", { name: mailingsCopy.mailingEditor.exceptTitle });
  await openGroup(menu.locator("summary", { hasText: copy.conditions.mpAskGroup }));
  await openGroup(menu.locator("summary", { hasText: letter }));
  const choice = menu.locator("details[open]").getByRole("button", { name: new RegExp(`^${signed}`) });
  await expect(choice).toBeVisible();
  // Its choices in sight, as a phone's box scrolls inside to show them.
  await inView(choice);
  await frame(page, "Where their MP stands on the letter", { window: true });
  story(
    "The part's box says who gets it: those with an MP who hasn't signed. A reader with no MP gets neither this part nor its opposite.",
  );
  await savedAfter(page, () => choice.click());
  const who = copy.conditions.mpDoesNotStand(letter, signed);
  const box = words.getByText(mailingsCopy.mailingEditor.onlyForLabel(who));
  await expect(box).toBeVisible();
  await inView(box);
  await frame(page, "Only for those whose MP hasn't signed", { window: true });
  story(
    "The preview's made-up reader starts with an MP who signed, so the part isn't there. Unpressing it shows the part.",
  );
  const preview = page.getByRole("region", { name: copy.sections.preview });
  const theirMp = preview.getByRole("button", { name: copy.conditions.mpStands(letter, signed) });
  await theirMp.click();
  await expect(theirMp).toHaveAttribute("aria-pressed", "false");
  await expect(preview.getByText("Could you ask your MP to sign the letter?")).toBeVisible();
  await inView(preview);
  await frame(page, "The preview, for someone whose MP hasn't signed", { window: true });
  story("Whether they have an MP is a button too. Without one, the part isn't there.");
  const hasMp = preview.getByRole("button", { name: copy.previewCases[HAS_MP]! });
  await hasMp.click();
  await expect(hasMp).toHaveAttribute("aria-pressed", "false");
  await expect(preview.getByText("Could you ask your MP", { exact: false })).toHaveCount(0);
  await frame(page, "The preview, for someone without an MP", { window: true });
});

test("A text on an approved template", async ({ page, request, flowDatabase }) => {
  story(
    "Staff broadcast to those who can be texted. A text has no subject or files: its words are a template WhatsApp has approved.",
  );
  await importLuma(request, BASE);
  addTemplates(flowDatabase);
  await logIn(page, flowDatabase);
  await startFromList(page, TEXT, TEXTABLE);
  await expect(templateBox(page)).toHaveAccessibleName(`${copy.templateLabel}: ${copy.pickTemplate}`);
  await frame(page, "The new text, its templates to choose from");
  story(
    "The dropdown gives each template's facts under its name: who made it, when WhatsApp approved it, when it was last used, and how many other broadcasts have it.",
  );
  await templateBox(page).click();
  await expect(page.getByRole("button", { name: "PauseCon room change", exact: true })).toBeVisible();
  await frame(page, "The templates, each with its facts", { window: true });
  story(
    "Choosing one names the text after it. Its words show once, in the preview, as a bubble with its Stop button, and can't be changed.",
  );
  await savedAfter(page, () => page.getByRole("button", { name: "PauseCon room change", exact: true }).click());
  await expect(page.getByRole("heading", { name: "PauseCon room change", level: 1 })).toBeVisible();
  await frame(page, "A template chosen");
  story("They choose the time.");
  await savedAfter(page, () => page.getByLabel(mailingCopy.hour, { exact: false }).selectOption("14"));
  const send = page.getByRole("region", { name: copy.sections.send });
  await inView(send);
  await frame(page, "When, and what it costs", { window: true });
  await send.getByRole("button", { name: copy.schedule(TEXTABLE, "text") }).click();
  await expect(page.getByRole("button", { name: mailingCopy.unschedule })).toBeVisible();
  await frame(page, "The text, scheduled");
});

test("A template's words edited as a new one, and an unused one deleted", async ({ page, request, flowDatabase }) => {
  story(
    "Under the template chosen, two quiet buttons: its words as a new template, and, while no other broadcast has it, deleting it.",
  );
  await importLuma(request, BASE);
  addTemplates(flowDatabase);
  await logIn(page, flowDatabase);
  await startFromList(page, TEXT, TEXTABLE);
  await savedAfter(page, () => chooseTemplate(page, "PauseCon room change"));
  await inView(page.getByRole("button", { name: copy.deleteTemplate }));
  await frame(page, "A template chosen, with Edit and Delete under it", { window: true });
  story(
    "Edit frees its words to change, under its name numbered. Till they change they're the approved template's still, so there's nothing to send for approval.",
  );
  await savedAfter(page, () => page.getByRole("button", { name: copy.editTemplate }).click());
  await expect(page.getByLabel(copy.templateName)).toHaveValue(copy.copyName("PauseCon room change", 2));
  const approval = page.getByRole("button", { name: copy.submitTemplate });
  await expect(approval).toHaveCount(0);
  await inView(page.getByLabel(copy.templateName));
  await frame(page, "Its words as a new template", { window: true });
  story("Once they've changed, they're new words, and Send for approval is under the preview.");
  await caretAtEnd(page.getByRole("textbox", { name: copy.templateWords }));
  await savedAfter(page, () => page.keyboard.type(" Follow the signs."));
  await expect(approval).toBeEnabled();
  // The preview shows the words once it has caught up with them.
  await expect(
    page.getByRole("region", { name: copy.previewNew, exact: false }).getByText(/Follow the signs\./),
  ).toBeVisible();
  await inView(approval);
  await frame(page, "Changed, to send for approval", { window: true });
  story(
    "While a new template has anything written, the dropdown is greyed, so choosing another can't lose it. They discard it, pressed twice, which frees the dropdown.",
  );
  const discard = page.getByRole("button", { name: copy.discardTemplate });
  await inView(discard);
  await frame(page, "The dropdown greyed, with Discard beside it", { window: true });
  await discard.click();
  await savedAfter(page, () => page.getByRole("button", { name: staffVocabulary.deleteItShort }).click());
  story(
    "They choose an old template instead, and delete it: pressed twice, it goes from WhatsApp and from the dropdown, and the draft chooses again.",
  );
  await savedAfter(page, () => chooseTemplate(page, "Local group meetup"));
  await page.getByRole("button", { name: copy.deleteTemplate }).click();
  await expect(page.getByRole("button", { name: staffVocabulary.deleteItShort })).toBeVisible();
  await frame(page, "Delete, pressed once");
  await page.getByRole("button", { name: staffVocabulary.deleteItShort }).click();
  await expect(templateBox(page)).toHaveAccessibleName(`${copy.templateLabel}: ${copy.pickTemplate}`);
  await templateBox(page).click();
  await expect(page.getByRole("button", { name: "PauseCon room change", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Local group meetup", exact: true })).toHaveCount(0);
  await frame(page, "Deleted, gone from the dropdown", { window: true });
});

test("The site is updated under an open draft", async ({ page, request, flowDatabase }) => {
  story(
    "A draft is open when a deploy renames what its buttons call. The next button pressed finds so, and a dialog over the page says the site's been updated, with Reload.",
  );
  await importLuma(request, BASE);
  addTemplates(flowDatabase);
  await logIn(page, flowDatabase);
  await startFromList(page, TEXT, TEXTABLE);
  // A call to a Server Action no build has, as a button on a page opened before the deploy makes.
  // The server answers it 409.
  expectConsole(/409 \(Conflict\)/);
  await page.evaluate(() => fetch("/", { method: "POST", headers: { "Next-Action": `40${"0".repeat(40)}` } }));
  const dialog = page.getByRole("dialog", { name: shellCopy.siteUpdated.title });
  await expect(dialog).toBeVisible();
  await frame(page, "The site has been updated");
  story("Its × closes it, to copy something off the page first; Reload opens the page afresh.");
  await dialog.getByRole("button", { name: shellCopy.siteUpdated.close }).click();
  await expect(dialog).toBeHidden();
  await frame(page, "Closed, to copy first");
  await page.evaluate(() => fetch("/", { method: "POST", headers: { "Next-Action": `40${"0".repeat(40)}` } }));
  await dialog.getByRole("button", { name: shellCopy.siteUpdated.reload }).click();
  await expect(dialog).toBeHidden();
  await expect(templateBox(page)).toBeVisible();
  await frame(page, "Reloaded");
});

test("A text on new words", async ({ page, request, flowDatabase }) => {
  story(
    "No template says it, so staff choose New template, the dropdown's last choice, and name it. There are fields, but no parts for only some, as WhatsApp's words are the same for everyone.",
  );
  await importLuma(request, BASE);
  addTemplates(flowDatabase);
  await logIn(page, flowDatabase);
  await startFromList(page, TEXT, TEXTABLE);
  await chooseTemplate(page, copy.newTemplate);
  const words = page.getByRole("textbox", { name: copy.templateWords });
  await words.click();
  await page.keyboard.type("The march meets at 11:00 at Parliament Square.");
  await savedAfter(page, () => page.getByLabel(copy.templateName).fill("March day: where to meet"));
  await savedAfter(page, () => page.getByLabel(mailingCopy.hour, { exact: false }).selectOption("14"));
  const send = page.getByRole("region", { name: copy.sections.send });
  await inView(send);
  await expect(send.getByText(copy.schedulesForApproval(1))).toBeVisible();
  await frame(page, "New words: Schedule sends them to WhatsApp for approval too", { window: true });
  story(
    "Or they send them on their own first, from under their preview, before the test copy, as a test can't go till WhatsApp approves them.",
  );
  const preview = page.getByRole("region", { name: copy.sections.preview });
  await inView(preview.getByRole("button", { name: copy.submitTemplate }));
  await frame(page, "Send for approval, under the preview", { window: true });
  const draftPage = page.url();
  const id = new URL(draftPage).pathname.split("/").at(-1);
  await preview.getByRole("button", { name: copy.submitTemplate }).click();
  story(
    "Sent, it stays on the draft, at its top, where a strip says they've gone and the words are locked till WhatsApp decides.",
  );
  await expect(page.getByRole("button", { name: copy.withdrawTemplate })).toBeVisible();
  await expect(page).toHaveURL(draftPage);
  await frame(page, "The draft, sent for approval");
  story("The list says the draft is waiting for WhatsApp.");
  await page.goto(`${BASE}${staffHref.broadcasts}`);
  await expect(page.getByText(copy.standing.waiting)).toBeVisible();
  await frame(page, "The list, the draft waiting for WhatsApp");
  story("Whoever sent them, and the admin, on All for broadcasts, get the words by email.");
  const sent = newestEmail(
    (one) => one.Subject === broadcastsCopy.notifications.templateSubmitted.title("March day: where to meet"),
  )!;
  expect(sent.To).toContain(staffEmail());
  expect(sent.To).toContain(ADMIN);
  await emailFrame(page, sent, "The email saying they've gone for approval");
  await page.goto(draftPage);
  await inView(templateBox(page));
  await frame(page, "Its words locked", { window: true });
  story(
    "WhatsApp rejects them, and its webhook tells the site why, as a code. The draft says what it means in plain words, and the words can be changed and sent again.",
  );
  const [name] = runSql(flowDatabase, "SELECT meta_name FROM whatsapp_template_variants WHERE status = 'pending'");
  await postWhatsAppWebhook(request, BASE, templateStatus(name, "REJECTED", "INVALID_FORMAT"));
  await page.goto(`${BASE}${staffHref.broadcast(id!)}`);
  await expect(
    page.getByText(broadcastsCopy.notifications.templateRejectedWhy.reasons.INVALID_FORMAT!, { exact: false }),
  ).toBeVisible();
  await frame(page, "Rejected, and what to do");
  story("The list says so too, until the words go for approval again or a template is chosen.");
  await page.goto(`${BASE}${staffHref.broadcasts}`);
  await expect(page.getByText(copy.standing.rejected, { exact: true })).toBeVisible();
  await frame(page, "The list, the draft WhatsApp rejected");
});

test("A text scheduled before WhatsApp approves it", async ({ page, request, flowDatabase }) => {
  story(
    "Staff write a text on a new template and choose its time. Under the time, a sentence says how long it keeps trying to reach anyone it hasn't, seven days unless they choose otherwise, and until when.",
  );
  await importLuma(request, BASE);
  await logIn(page, flowDatabase);
  await startFromList(page, TEXT, TEXTABLE);
  const id = new URL(page.url()).pathname.split("/").at(-1);
  await chooseTemplate(page, copy.newTemplate);
  await page.getByRole("textbox", { name: copy.templateWords }).click();
  await page.keyboard.type("The march meets at 11:00 at Parliament Square.");
  await savedAfter(page, () => page.getByLabel(copy.templateName).fill("March day: where to meet"));
  await savedAfter(page, () => page.getByLabel(mailingCopy.hour, { exact: false }).first().selectOption("14"));
  const when = page.getByRole("region", { name: copy.sections.when });
  await inView(when);
  await frame(page, "When, and how long it keeps trying", { window: true });
  story("The ? after it says at length why it keeps trying, and what to choose.");
  await openBubble(when.getByRole("button", { name: copy.whyKeepsTrying }));
  await frame(page, "Why it keeps trying", { window: true });
  await page.keyboard.press("Escape");
  story("A reminder for the day itself: they choose 12 hours, so it never arrives a day late.");
  await savedAfter(page, () =>
    when.getByRole("combobox", { name: copy.keepsTryingFor }).selectOption({ label: copy.finishChoice(720) }),
  );
  await frame(page, "Keeps trying for 12 hours", { window: true });
  story("WhatsApp hasn't approved the template, so Schedule says it sends it for approval too.");
  const send = page.getByRole("region", { name: copy.sections.send });
  await inView(send);
  await frame(page, "Schedule sends the template for approval too", { window: true });
  await send.getByRole("button", { name: copy.schedule(TEXTABLE, "text") }).click();
  story(
    "Scheduled, its page says when it keeps trying until, and in blue that it waits for WhatsApp to approve the template. It goes at its time once it has.",
  );
  await expect(page.getByRole("button", { name: mailingCopy.unschedule })).toBeVisible();
  await frame(page, "Scheduled, waiting for WhatsApp");
  story("Change the times changes both its time and when it keeps trying until.");
  await openBubble(page.getByRole("button", { name: copy.changeTimes }));
  await frame(page, "Change the times", { window: true });
  story("The list says it's waiting for WhatsApp too.");
  await page.goto(`${BASE}${staffHref.broadcasts}`);
  await expect(page.getByText(copy.standing.waiting)).toBeVisible();
  await frame(page, "The list, the text waiting for WhatsApp");
  story(
    "Its time comes, and WhatsApp still hasn't decided. It waits, and whoever scheduled it, and the admin, on All for broadcasts, are told once.",
  );
  runSql(flowDatabase, `UPDATE mailings SET due_at = now() - interval '1 hour' WHERE id = ${id}`);
  await runSending(request);
  const waiting = newestEmail(
    (one) => one.Subject === broadcastsCopy.notifications.broadcastWaiting.title("March day: where to meet"),
  )!;
  await emailFrame(page, waiting, "The email: its time came before WhatsApp approved it");
  story(
    "WhatsApp rejects the template. The text is a draft again, to change and schedule again, and the email of the rejection says so.",
  );
  const [name] = runSql(flowDatabase, "SELECT meta_name FROM whatsapp_template_variants WHERE status = 'pending'");
  await postWhatsAppWebhook(request, BASE, templateStatus(name!, "REJECTED", "INVALID_FORMAT"));
  const rejected = newestEmail(
    (one) => one.Subject === broadcastsCopy.notifications.templateRejected.title("March day: where to meet"),
  )!;
  await emailFrame(page, rejected, "The email: rejected, and a draft again");
});

test("A text WhatsApp never approves", async ({ page, request, flowDatabase }) => {
  story(
    "A text was scheduled before WhatsApp approved its template, to keep trying for an hour. The hour passes, and WhatsApp still hasn't approved it.",
  );
  await importLuma(request, BASE);
  await importCivicrm(request, BASE);
  const id = addDueText(flowDatabase, "PauseCon doors", staffEmail(), "pending");
  runSql(flowDatabase, `UPDATE mailings SET due_at = now() - interval '2 hours', finish_minutes = 60 WHERE id = ${id}`);
  await runSending(request);
  story("It stopped trying, and was never sent. Whoever scheduled it, and the admin, on All for broadcasts, are told.");
  const told = newestEmail(
    (one) => one.Subject === broadcastsCopy.notifications.broadcastGaveUp.title["approval"]("PauseCon doors"),
  )!;
  await emailFrame(page, told, "The email: never sent");
  await logIn(page, flowDatabase);
  await page.goto(`${BASE}${staffHref.broadcast(id!)}`);
  await expect(page.getByText(copy.gaveUp.approval)).toBeVisible();
  await frame(page, "Never sent, as WhatsApp didn't approve the template");
  await page.goto(`${BASE}${staffHref.broadcasts}`);
  await expect(page.getByText(copy.standing.gaveUp.approval())).toBeVisible();
  await frame(page, "The list, the text never sent");
});

test("WhatsApp pauses a template", async ({ page, request, flowDatabase }) => {
  story(
    "A text on an approved template is due. WhatsApp pauses the template, as people blocked or reported texts on it, and its webhook tells the site.",
  );
  await importLuma(request, BASE);
  await importCivicrm(request, BASE);
  addDueText(flowDatabase, "PauseCon doors", staffEmail());
  await postWhatsAppWebhook(request, BASE, templateStatus("flow_text_1", "PAUSED"));
  story(
    "The text stops. The admin, on All for broadcasts, is emailed that the template was paused, and so is whoever watches a text on it, as the one who scheduled it does.",
  );
  const paused = newestEmail(
    (one) => one.Subject === broadcastsCopy.notifications.templatePaused.title("PauseCon doors"),
  )!;
  expect(paused.To).toContain(staffEmail());
  await emailFrame(page, paused, "The email: the template paused");
  story("The list of broadcasts says so at its top, and that the text stopped, till someone dismisses each.");
  await logIn(page, flowDatabase);
  await page.goto(`${BASE}${staffHref.broadcasts}`);
  const strips = await everyStrip(page);
  await expect(
    strips.filter({ hasText: broadcastsCopy.notifications.templatePaused.title("PauseCon doors") }),
  ).toBeVisible();
  await expect(
    strips.filter({ hasText: broadcastsCopy.notifications.broadcastGaveUp.title["template"]("PauseCon doors") }),
  ).toBeVisible();
  await frame(page, "The list, with the template paused and the text stopped");
});

test("A template's quality drops", async ({ page, request, flowDatabase }) => {
  story(
    "A text on an approved template is scheduled. WhatsApp lowers the template's quality score to medium, as some people blocked, reported or didn't read texts on it, and its webhook tells the site. It may pause the template if it drops further.",
  );
  addDueText(flowDatabase, "PauseCon doors", staffEmail());
  await postWhatsAppWebhook(request, BASE, templateQuality("flow_text_1", "YELLOW"));
  story("Whoever watches a text on it, and the admin, on All for broadcasts, are emailed. The text still sends.");
  const title = broadcastsCopy.notifications.templateQuality.title("PauseCon doors");
  const warned = newestEmail((one) => one.Subject === title)!;
  expect(warned.To).toContain(staffEmail());
  await emailFrame(page, warned, "The email: the template's quality dropped");
  story("The list of broadcasts says so at its top, with a button to the text, to write it new words.");
  await logIn(page, flowDatabase);
  await page.goto(`${BASE}${staffHref.broadcasts}`);
  const strips = await everyStrip(page);
  await expect(strips.filter({ hasText: title })).toBeVisible();
  await frame(page, "The list, with the template's quality dropped");
  story("WhatsApp's score goes back to high. The warning goes by itself.");
  await postWhatsAppWebhook(request, BASE, templateQuality("flow_text_1", "GREEN", "YELLOW"));
  await reload(page);
  await expect(strips).toBeHidden();
  await frame(page, "The list, the warning gone");
});

test("WhatsApp lowers our number's limit", async ({ page, request, flowDatabase }) => {
  story(
    "WhatsApp lowers how many people our number can text a day, for its quality, and its webhook tells the site. Everyone on All for broadcasts hears of it.",
  );
  await postWhatsAppWebhook(request, BASE, numberDowngraded());
  const title = broadcastsCopy.notifications.whatsAppAlert.title("phone_number_quality_update");
  const alert = newestEmail((one) => one.Subject === title)!;
  await emailFrame(page, alert, "The email, with what WhatsApp said");
  story("It's news at the top of the list of broadcasts, with a button to WhatsApp Manager.");
  await logIn(page, flowDatabase);
  await page.goto(`${BASE}${staffHref.broadcasts}`);
  const strip = (await everyStrip(page)).filter({ hasText: title });
  await expect(strip).toBeVisible();
  await frame(page, "The news on the list");
  story("Someone has read it, and dismisses it. It's gone for everyone.");
  await strip.getByRole("button", { name: notificationsCopy.strips.dismiss }).click();
  await expect(strip).toBeHidden();
  await frame(page, "Dismissed");
});

test("A text's preview, as WhatsApp shows it", async ({ page, request, flowDatabase }) => {
  story(
    "Staff write a text's new words with a link in them. WhatsApp shows a small card for a link at the top of a text, made from the page, and folds the words at five lines, so the preview does too.",
  );
  await importLuma(request, BASE);
  await logIn(page, flowDatabase);
  await startFromList(page, TEXT, TEXTABLE);
  await chooseTemplate(page, copy.newTemplate);
  await page.getByRole("textbox", { name: copy.templateWords }).click();
  await page.keyboard.type("The march meets at 11:00 at Parliament Square. Details: https://pauseai.uk/march");
  for (const line of ["Bring water.", "Wear orange.", "Look for the flags."]) {
    await page.keyboard.press("Enter");
    await page.keyboard.type(line);
  }
  await savedAfter(page, () => page.getByLabel(copy.templateName).fill("March day: what to bring"));
  const preview = page.getByRole("button", { name: copy.readMore });
  await expect(page.getByText("March Against AI Extinction & for a pause")).toBeVisible();
  await inView(preview);
  await frame(page, "The preview: the link's card, and the words folded at Read more", { window: true });
  story("Read more opens the rest, as it does on their phone.");
  await preview.click();
  await expect(preview).toBeHidden();
  await frame(page, "The words opened", { window: true });
});

test("A Google Maps link first in a text", async ({ page, request, flowDatabase }) => {
  story(
    "Staff write a text whose first link is to Google Maps. WhatsApp breaks the card for that link in a template's text, so the preview warns them to put another link first.",
  );
  await importLuma(request, BASE);
  await logIn(page, flowDatabase);
  await startFromList(page, TEXT, TEXTABLE);
  await chooseTemplate(page, copy.newTemplate);
  await page.getByRole("textbox", { name: copy.templateWords }).click();
  await page.keyboard.type("We meet at 11:00 at Parliament Square: https://maps.app.goo.gl/AbCdEfGh12345");
  await savedAfter(page, () => page.getByLabel(copy.templateName).fill("March day: where to meet"));
  const warning = page.getByText(copy.mapsFirst);
  await inView(warning);
  await frame(page, "The warning under the preview", { window: true });
  story("With the march's page linked before the map, the warning goes.");
  await caretAtStart(page.getByRole("textbox", { name: copy.templateWords }));
  await savedAfter(page, () => page.keyboard.type("Details: https://pauseai.uk/march "));
  await expect(warning).toBeHidden();
  await expect(page.getByText("March Against AI Extinction & for a pause")).toBeVisible();
  await inView(page.getByRole("button", { name: copy.submitTemplate }));
  await frame(page, "No warning, the march's page first", { window: true });
});

test("Words too long for WhatsApp", async ({ page, request, flowDatabase }) => {
  story("Staff write a new template for a text, longer than WhatsApp takes.");
  await importLuma(request, BASE);
  await logIn(page, flowDatabase);
  await startFromList(page, TEXT, TEXTABLE);
  await chooseTemplate(page, copy.newTemplate);
  await page.getByRole("textbox", { name: copy.templateWords }).click();
  await page.keyboard.insertText("The march meets at 11:00 at Parliament Square. ".repeat(25).trim());
  await savedAfter(page, () => page.getByLabel(copy.templateName).fill("March day: where to meet"));
  await savedAfter(page, () => page.getByLabel(mailingCopy.hour, { exact: false }).selectOption("14"));
  story("Under Send for approval, the writer says to shorten them, and the button is off till they're short enough.");
  const preview = page.getByRole("region", { name: copy.sections.preview });
  await expect(preview.getByText(copy.problems["too-long"])).toBeVisible();
  await expect(preview.getByRole("button", { name: copy.submitTemplate })).toBeDisabled();
  await inView(preview.getByText(copy.problems["too-long"]));
  await frame(page, "Words too long, under Send for approval", { window: true });
});

test("WhatsApp approves new words", async ({ page, request, flowDatabase }) => {
  story("Staff send a text's new words to WhatsApp for approval, as in the flow before.");
  await importLuma(request, BASE);
  await logIn(page, flowDatabase);
  await startFromList(page, TEXT, TEXTABLE);
  const id = new URL(page.url()).pathname.split("/").at(-1);
  await chooseTemplate(page, copy.newTemplate);
  await page.getByRole("textbox", { name: copy.templateWords }).click();
  await page.keyboard.type("Doors open at 09:30 for PauseCon.");
  await savedAfter(page, () => page.getByLabel(copy.templateName).fill("PauseCon doors"));
  await savedAfter(page, () => page.getByLabel(mailingCopy.hour, { exact: false }).selectOption("14"));
  await page.getByRole("button", { name: copy.submitTemplate }).click();
  await expect(page.getByRole("button", { name: copy.withdrawTemplate })).toBeVisible();
  story("What goes to WhatsApp: the words, with a footer saying how to stop and a Stop button, as every text has.");
  const [name] = runSql(flowDatabase, "SELECT meta_name FROM whatsapp_template_variants WHERE status = 'pending'");
  await textFrame(
    page,
    OUR_CHAT,
    templateSent(flowDatabase, name!),
    "What went to WhatsApp for approval",
    `Sent to WhatsApp for approval: ${name}`,
  );
  story(
    "WhatsApp approves them, and its webhook tells the site. Whoever sent them, and the admin, on All for broadcasts, are emailed, with a link to the text.",
  );
  await postWhatsAppWebhook(request, BASE, templateStatus(name!, "APPROVED"));
  const told = newestEmail(
    (one) => one.Subject === broadcastsCopy.notifications.templateApproved.title("PauseCon doors"),
  )!;
  await emailFrame(page, told, "The email saying WhatsApp approved them");
  story("The list says the draft is approved, with a green dot, so it's plain it's ready to schedule.");
  await page.goto(`${BASE}${staffHref.broadcasts}`);
  await expect(page.getByText(copy.standing.approved(TEXTABLE))).toBeVisible();
  await frame(page, "The list, the draft WhatsApp approved");
  story("On the draft, the text can be scheduled now.");
  await page.goto(`${BASE}${staffHref.broadcast(id!)}`);
  const send = page.getByRole("region", { name: copy.sections.send });
  await expect(send.getByRole("button", { name: copy.schedule(TEXTABLE, "text") })).toBeEnabled();
  await inView(send);
  await frame(page, "Approved, ready to schedule", { window: true });
});

/**
 * A text to those who can be texted, on a template of one variant,
 * approved, or one WhatsApp is still reviewing (`status`), scheduled for an
 * hour ago by `scheduledBy`, as scheduling leaves one; its ID.
 */
function addDueText(database: string, title: string, scheduledBy: string, status = "approved"): string {
  const approved = status === "approved";
  const variant = addRowTo(database, "whatsapp_template_variants", {
    name: title,
    body: WORDS,
    status,
    created_by: "jo@pauseai.uk",
    approved_at: approved ? sql("now() - interval '1 day'") : null,
    meta_name: "flow_text_1",
    category: approved ? "MARKETING" : null,
    footer: TEXT_PROVIDERS.whatsapp.stopLine,
  });
  const template = addRowTo(database, "whatsapp_templates", {
    name: title,
    default_variant_id: variant.id,
    created_by: "jo@pauseai.uk",
  });
  const mailing = addRowTo(database, "mailings", {
    provider: "whatsapp",
    title,
    subject: "",
    channel: "text",
    topic: "events",
    filter: { list: "supporters", params: { contact: "text:events:yes" } },
    body: { type: "doc", content: [] },
    created_by: "jo@pauseai.uk",
    sent_from: "+447700900000",
    from_name: "PauseAI UK",
    due_at: sql("now() - interval '1 hour'"),
    state: "scheduled",
    template_id: template.id,
  });
  const id = String(mailing.id);
  addRowTo(database, "audit_log", {
    actor: scheduledBy,
    action: "schedule broadcast",
    details: { id: mailing.id, recipients: TEXTABLE },
  });
  watchedBy(database, id, [
    ["jo@pauseai.uk", "created"],
    [scheduledBy, "scheduled"],
  ]);
  return id;
}

/** A text sent by WhatsApp: its ID, and its copy's ID, number (digits alone) and WhatsApp's ID for it. */
async function textSent(request: APIRequestContext, database: string) {
  await importLuma(request, BASE);
  await importCivicrm(request, BASE);
  const id = addDueText(database, "PauseCon doors", staffEmail());
  await runSending(request);
  const [copy, number, wamid] = runSql(
    database,
    `SELECT c.id || '|' || substr(c.address, 2) || '|' || (SELECT s.message_id FROM sends s WHERE s.broadcast_message_id = c.id AND s.outcome = 'sent' ORDER BY s.at DESC LIMIT 1) FROM broadcast_messages c WHERE c.mailing_id = ${id}`,
  )[0].split("|");
  return { id, copy, number, wamid };
}

test("A text with a map of where to meet", async ({ page, request, flowDatabase }) => {
  story(
    "Staff write new words for a text, and choose a place for its top: a map of where to meet, which opens their map app when tapped.",
  );
  await importLuma(request, BASE);
  await logIn(page, flowDatabase);
  await startFromList(page, TEXT, TEXTABLE);
  await chooseTemplate(page, copy.newTemplate);
  await page.getByRole("textbox", { name: copy.templateWords }).click();
  await page.keyboard.type("We meet at noon. Look for the orange flags.");
  await savedAfter(page, () => page.getByLabel(copy.templateName).fill("March day: where to meet"));
  await savedAfter(page, () => page.getByRole("radio", { name: copy.textTop.place }).click());
  const find = page.getByLabel(copy.placeChooser.find);
  await inView(find);
  await frame(page, "A place for its top, to find", { window: true });
  story(
    "They paste the short link Google Maps' Share button gives. The site follows it, and finds the place it points at.",
  );
  await find.fill("https://maps.app.goo.gl/G5TcwgTuzbJg7i2v5");
  await savedAfter(page, () => page.getByRole("button", { name: copy.placeChooser.findButton }).click());
  const name = page.getByLabel(copy.placeChooser.name, { exact: true });
  await expect(name).toHaveValue("All Souls' Place");
  await frame(page, "The place the link points at", { window: true });
  story(
    "Or they search for it by name: they take that place off with its ×, and search. WhatsApp shows the name under the map, so they make it say where exactly.",
  );
  await page.getByRole("button", { name: copy.placeChooser.remove }).click();
  await find.fill("Parliament Square");
  await savedAfter(page, () => find.press("Enter"));
  await expect(name).toHaveValue("Parliament Square");
  await savedAfter(page, () => name.fill("Parliament Square, by the statues"));
  story("They add a reply button, whose tap comes back as the supporter's reply.");
  await page.getByRole("button", { name: copy.replyButtons.addReply }).click();
  await savedAfter(page, () => page.getByLabel(copy.replyButtons.words).fill("I'm coming"));
  await inView(page.getByLabel(copy.replyButtons.words));
  await frame(page, "Found by name and renamed, and a reply button", { window: true });
  story("The preview shows the map at the top of the text, the place's name and address under it, and the button.");
  const preview = page.getByRole("region", { name: copy.sections.preview });
  await inView(preview);
  await expect(preview.getByText("Parliament Square, by the statues")).toBeVisible();
  await frame(page, "The preview, with its map and button", { window: true });
  story(
    "Sent for approval, WhatsApp gets a template with a place at its top and the button. The place itself goes with each text, so it can change later.",
  );
  await preview.getByRole("button", { name: copy.submitTemplate }).click();
  await expect(page.getByRole("button", { name: copy.withdrawTemplate })).toBeVisible();
  const [template] = runSql(flowDatabase, "SELECT meta_name FROM whatsapp_template_variants WHERE status = 'pending'");
  await textFrame(
    page,
    OUR_CHAT,
    templateSent(flowDatabase, template!),
    "What went to WhatsApp for approval",
    `Sent to WhatsApp for approval: ${template}`,
  );
});

test("A text with a picture at its top", async ({ page, request, flowDatabase }) => {
  story("Staff write new words for a text, and add a picture for its top, which WhatsApp shows over the words.");
  await importLuma(request, BASE);
  await logIn(page, flowDatabase);
  await startFromList(page, TEXT, TEXTABLE);
  await chooseTemplate(page, copy.newTemplate);
  await page.getByRole("textbox", { name: copy.templateWords }).click();
  await page.keyboard.type("The march is on Saturday. Details at https://pauseai.uk/march");
  await savedAfter(page, () => page.getByLabel(copy.templateName).fill("March banner"));
  await savedAfter(page, () => page.getByRole("radio", { name: copy.textTop.picture }).click());
  const add = page.getByRole("button", { name: copy.pictureChooser.choose });
  await inView(add);
  await frame(page, "A box to drop, paste or add a picture", { window: true });
  story("They add the march's banner. The site keeps it, and it can change after approval, as each text sends it.");
  await savedAfter(page, () =>
    page
      .locator('input[type=file][accept="image/jpeg,image/png"]')
      .setInputFiles(join(__dirname, "..", "fixtures", "pictures", "march-banner.png")),
  );
  const shown = page.getByRole("img", { name: copy.pictureChooser.shown });
  await expect(shown).toBeVisible();
  await frame(page, "The picture chosen, with its × to take it off", { window: true });
  story(
    "The preview shows the picture over the words, and under it the small card WhatsApp makes for the link: the site's name and its address.",
  );
  const preview = page.getByRole("region", { name: copy.sections.preview });
  await inView(preview);
  await expect(preview.locator('img[src^="/api/text-pictures/"]')).toBeVisible();
  await expect(preview.getByText("PauseAI UK", { exact: true })).toBeVisible();
  await frame(page, "The preview, with the picture at its top and the link's small card", { window: true });
  story("Sent for approval, WhatsApp gets the picture as the template's example, uploaded to the site's Meta app.");
  await preview.getByRole("button", { name: copy.submitTemplate }).click();
  await expect(page.getByRole("button", { name: copy.withdrawTemplate })).toBeVisible();
  const [template] = runSql(flowDatabase, "SELECT meta_name FROM whatsapp_template_variants WHERE status = 'pending'");
  await textFrame(
    page,
    OUR_CHAT,
    templateSent(flowDatabase, template!),
    "What went to WhatsApp for approval",
    `Sent to WhatsApp for approval: ${template}`,
  );
});

/**
 * A template with two variants WhatsApp has approved: one for those who registered for the past London march, and one
 * for everyone else.
 */
function addTwoVariants(database: string) {
  const variant = (name: string, text: string) =>
    addRowTo(database, "whatsapp_template_variants", {
      name,
      body: paragraph({ type: "text", text }),
      created_by: "jo@pauseai.uk",
      approved_at: "2026-10-01T10:00:00Z",
      footer: TEXT_PROVIDERS.whatsapp.stopLine,
    });
  const first = variant(
    "We are flyering on Saturday, for all but those who registered",
    "We are flyering on Saturday. Could you spare an hour?",
  );
  const second = variant(
    "We are flyering on Saturday, for those who registered",
    "Thank you for marching. We are flyering on Saturday.",
  );
  addRowTo(database, "whatsapp_templates", {
    name: "We are flyering on Saturday.",
    condition: registeredFor("evt-fixture-past-london-march"),
    default_variant_id: first.id,
    conditional_variant_id: second.id,
    created_by: "jo@pauseai.uk",
  });
}

test("A template with two variants chosen", async ({ page, request, flowDatabase }) => {
  story(
    "A template has two variants WhatsApp approved: one for those who went to the London march, and one for everyone else. Staff choose it as they would any template.",
  );
  await importLuma(request, BASE);
  addTemplates(flowDatabase);
  addTwoVariants(flowDatabase);
  await logIn(page, flowDatabase);
  await startFromList(page, TEXT, TEXTABLE);
  await templateBox(page).click();
  const both = page.getByRole("button", { name: "We are flyering on Saturday.", exact: true });
  await expect(both).toBeVisible();
  await frame(page, "The template in the dropdown, marked as having two variants", { window: true });
  story("Choosing it brings both variants, a tab each, with their words as WhatsApp approved them.");
  await savedAfter(page, () => both.click());
  await expect(versionTabs(page).first()).toBeVisible();
  await inView(versionTabs(page).first());
  await frame(page, "Chosen: a tab for each variant, the London marchers' open", { window: true });
  story("The list of broadcasts marks the draft the same way, beside its title.");
  const draft = page.url();
  await page.goto(`${BASE}${staffHref.broadcasts}`);
  await expect(page.getByText(copy.twoVariants)).toBeVisible();
  await frame(page, "The draft in the list, marked as having two variants");
  await page.goto(draft);
  story("Choosing a template with one variant makes that the whole text, with no tabs.");
  await savedAfter(page, () => chooseTemplate(page, "PauseCon room change"));
  await expect(versionTabs(page)).toHaveCount(0);
  await frame(page, "A template with one variant, no tabs", { window: true });
});

test("A text with a variant for some", async ({ page, request, flowDatabase }) => {
  story(
    "Staff write new words for a text, then give those who registered for an event a variant of their own, with the button an email's conditional parts have, beside the words.",
  );
  await importLuma(request, BASE);
  await logIn(page, flowDatabase);
  await startFromList(page, TEXT, TEXTABLE);
  await chooseTemplate(page, copy.newTemplate);
  await page.getByRole("textbox", { name: copy.templateWords }).click();
  await page.keyboard.type("The march is this Saturday at noon. Will you join us?");
  await savedAfter(page, () => page.getByLabel(copy.templateName).fill("March this Saturday"));
  await openBubble(page.getByRole("button", { name: mailingsCopy.mailingEditor.addOnlyFor }));
  await openGroup(
    page
      .getByRole("group", { name: mailingsCopy.mailingEditor.onlyTitle })
      .locator("summary", { hasText: copy.conditions.registeredGroup }),
  );
  await page.getByLabel(staffVocabulary.filters.narrow).fill("protest");
  await inView(page.getByLabel(staffVocabulary.filters.narrow));
  await frame(page, "Any event, searched", { window: true });
  story(
    "Choosing one splits the text in two: a variant for those who registered, and one for everyone else, a tab each, worded as the preview's toggle is, with how many each goes to. Both start as copies of what was written.",
  );
  await savedAfter(page, () =>
    page
      .getByRole("group", { name: mailingsCopy.mailingEditor.onlyTitle })
      .getByRole("button", { name: /Protest at Parliament/ })
      .click(),
  );
  const who = copy.conditions.registered("PauseAI London: Protest at Parliament");
  const tabs = versionTabs(page);
  await expect(tabs.first()).toContainText(who);
  await inView(tabs.first());
  await frame(page, "Two variants, a tab each", { window: true });
  story(
    "They give those who registered a reply button. Its words are still everyone else's, and WhatsApp rejects a second template with the same words, so the draft says to change one's before anything is sent.",
  );
  await page.getByRole("button", { name: copy.replyButtons.addReply }).click();
  await savedAfter(page, () => page.getByLabel(copy.replyButtons.words).fill("I'm coming"));
  await inView(page.getByText(copy.problems["versions-same-words"]));
  await frame(page, "The same words with a button of its own: stopped", { window: true });
  story("They change the words of the variant for those who registered, who know about the march already.");
  const words = page.getByRole("textbox", { name: copy.templateWords });
  // Selected whole by the page, not a shortcut, which the phone's browser doesn't take.
  await words.selectText();
  await savedAfter(page, () => page.keyboard.type("Thank you for registering. See you at noon on Saturday."));
  await frame(page, "Their own words", { window: true });
  story(
    "WhatsApp approves each variant by itself, so two go. It rejects the variant for those who registered. Its tab says why, and it can be changed and sent again.",
  );
  const preview = page.getByRole("region", { name: copy.sections.preview });
  await preview.getByRole("button", { name: copy.textVersions.submit(2) }).click();
  await expect(page.getByRole("button", { name: copy.withdrawTemplate })).toBeVisible();
  const [rejected] = runSql(
    flowDatabase,
    "SELECT v.meta_name FROM whatsapp_template_variants v JOIN whatsapp_templates t ON t.conditional_variant_id = v.id",
  );
  await postWhatsAppWebhook(request, BASE, templateStatus(rejected!, "REJECTED", "INVALID_FORMAT"));
  await reload(page);
  const why = page.getByText(broadcastsCopy.notifications.templateRejectedWhy.reasons.INVALID_FORMAT!, {
    exact: false,
  });
  await inView(why);
  await frame(page, "The variant WhatsApp rejected, and why", { window: true });
  await caretAtEnd(words);
  await savedAfter(page, () => page.keyboard.type(" Bring a friend."));
  await preview.getByRole("button", { name: copy.submitTemplate }).click();
  await expect(why).not.toBeVisible();
  await frame(page, "Changed and sent again");
});

test("A conditional variant on an approved template", async ({ page, request, flowDatabase }) => {
  story(
    "Staff choose a template WhatsApp has approved, then give those who registered for an event a variant of their own. It starts as a copy of the template's own words, so it's the same approved variant, and nothing goes for approval, but it's a new template now, so its words are free to change.",
  );
  await importLuma(request, BASE);
  addTemplates(flowDatabase);
  await logIn(page, flowDatabase);
  await startFromList(page, TEXT, TEXTABLE);
  await savedAfter(page, () => chooseTemplate(page, "PauseCon room change"));
  await openBubble(page.getByRole("button", { name: mailingsCopy.mailingEditor.addOnlyFor }));
  await openGroup(
    page
      .getByRole("group", { name: mailingsCopy.mailingEditor.onlyTitle })
      .locator("summary", { hasText: copy.conditions.registeredGroup }),
  );
  await page.getByLabel(staffVocabulary.filters.narrow).fill("protest");
  await savedAfter(page, () =>
    page
      .getByRole("group", { name: mailingsCopy.mailingEditor.onlyTitle })
      .getByRole("button", { name: /Protest at Parliament/ })
      .click(),
  );
  const tabs = versionTabs(page);
  await inView(tabs.first());
  await frame(page, "The variant, the same approved words", { window: true });
  story(
    "To say something else to those who registered, staff change their words. Only those go to WhatsApp, as everyone else's are approved.",
  );
  const words = page.getByRole("textbox", { name: copy.templateWords });
  await expect(words).toBeVisible();
  // Selected whole by the page, not a shortcut, which the phone's browser doesn't take.
  await words.selectText();
  await savedAfter(page, () => page.keyboard.type("PauseCon has moved to the Main Hall. Your seat is saved."));
  await frame(page, "Its own words, one template to approve", { window: true });
  story("They choose the time. Schedule says it sends the variant's words for approval too.");
  await savedAfter(page, () => page.getByLabel(mailingCopy.hour, { exact: false }).first().selectOption("14"));
  const send = page.getByRole("region", { name: copy.sections.send });
  await inView(send);
  await expect(send.getByText(copy.schedulesForApproval(1))).toBeVisible();
  await frame(page, "Schedule sends the variant's words too", { window: true });
  story("Or they send them first, from under the preview. The top of the draft says WhatsApp has them.");
  const preview = page.getByRole("region", { name: copy.sections.preview });
  await preview.getByRole("button", { name: copy.submitTemplate }).click();
  const withdraw = page.getByRole("button", { name: copy.withdrawTemplate });
  await expect(withdraw).toBeVisible();
  await frame(page, "The draft, the variant's words sent for approval");
  story("The variant's tab has its words as they went, locked, with the button that takes them back.");
  await inView(withdraw);
  await frame(page, "The variant's words, locked", { window: true });
  await withdraw.click();
  await page.getByRole("button", { name: copy.withdrawSure }).click();
  await expect(words).toBeVisible();
  await frame(page, "Taken back, to change", { window: true });
  story("Scheduled as it is, the variant's words go to WhatsApp again, and the text waits for its approval.");
  await send.getByRole("button", { name: copy.schedule(TEXTABLE, "text") }).click();
  await expect(page.getByRole("button", { name: mailingCopy.unschedule })).toBeVisible();
  await frame(page, "The text, scheduled");
});

test("A reply button tapped", async ({ page, request, flowDatabase }) => {
  story(
    "A supporter taps a text's reply button. WhatsApp sends the button's words back as their reply, which the site keeps on the page of the copy it answers, marked as a tap.",
  );
  const sent = await textSent(request, flowDatabase);
  await postWhatsAppWebhook(
    request,
    BASE,
    messageFrom(sent.number, "wamid.flow-tap", sent.wamid, { button: "I'm coming" }),
  );
  await logIn(page, flowDatabase);
  await page.goto(`${BASE}${staffHref.broadcastCopy(sent.id, sent.copy)}`);
  await expect(page.getByText("I'm coming")).toBeVisible();
  await frame(page, "Their tap, as a reply");
});

test("A text with two variants, written and approved", async ({ page, request, flowDatabase }) => {
  story(
    "Jane registered for the protest at Parliament. Mara, a member, didn't. Staff are writing one text for everyone who can be texted, with a map of where it meets. They add a link to sign up.",
  );
  await importLuma(request, BASE);
  await importCivicrm(request, BASE);
  const id = addProtestText(flowDatabase, staffEmail());
  await logIn(page, flowDatabase);
  await page.goto(`${BASE}${staffHref.broadcast(id!)}`);
  const words = page.getByRole("textbox", { name: copy.templateWords });
  const find = page.getByLabel(copy.placeChooser.find);
  await page.getByRole("button", { name: copy.replyButtons.addLink }).click();
  await page.getByLabel(copy.replyButtons.words).fill("Sign up");
  await savedAfter(page, () =>
    page.getByLabel(copy.replyButtons.address).fill("https://luma.com/fixture-london-protest"),
  );
  story(
    "Then a variant for those who registered, which starts as a copy. They give it the march's picture in place of the map, words of its own, and a reply button in place of the link.",
  );
  await openBubble(page.getByRole("button", { name: mailingsCopy.mailingEditor.addOnlyFor }));
  await openGroup(
    page
      .getByRole("group", { name: mailingsCopy.mailingEditor.onlyTitle })
      .locator("summary", { hasText: copy.conditions.registeredGroup }),
  );
  await page.getByLabel(staffVocabulary.filters.narrow).fill("protest");
  await savedAfter(page, () =>
    page
      .getByRole("group", { name: mailingsCopy.mailingEditor.onlyTitle })
      .getByRole("button", { name: /Protest at Parliament/ })
      .click(),
  );
  const who = copy.conditions.registered("PauseAI London: Protest at Parliament");
  const tabs = versionTabs(page);
  await expect(tabs.first()).toContainText(who);
  await savedAfter(page, () => page.getByRole("radio", { name: copy.textTop.picture }).click());
  await savedAfter(page, () =>
    page
      .locator('input[type=file][accept="image/jpeg,image/png"]')
      .setInputFiles(join(__dirname, "..", "fixtures", "pictures", "march-banner.png")),
  );
  await expect(page.getByRole("img", { name: copy.pictureChooser.shown })).toBeVisible();
  // Selected whole by the page, not a shortcut, which the phone's browser doesn't take.
  await words.selectText();
  await savedAfter(page, () => page.keyboard.type("Thank you for registering. See you at noon on Saturday."));
  await savedAfter(page, () => page.getByRole("button", { name: copy.replyButtons.remove, exact: true }).click());
  await page.getByRole("button", { name: copy.replyButtons.addReply }).click();
  await savedAfter(page, () => page.getByLabel(copy.replyButtons.words).fill("I'm coming"));
  await inView(tabs.first());
  await frame(page, "For those who registered: a picture, their own words, a reply button", { window: true });
  await tabs.last().click();
  await expect(find).toBeHidden();
  await inView(tabs.first());
  await frame(page, "For everyone else: the map, and a link to sign up", { window: true });
  story("The preview's toggle chooses whose copy it shows, as it does for an email's parts.");
  const preview = page.getByRole("region", { name: copy.sections.preview });
  await preview.getByRole("button", { name: who }).click();
  await inView(preview);
  await expect(preview.getByText(/Thank you for registering/)).toBeVisible();
  await frame(page, "The preview, for someone who registered", { window: true });
  await preview.getByRole("button", { name: who }).click();
  await expect(preview.getByText(/Will you join us/)).toBeVisible();
  await frame(page, "The preview, for everyone else", { window: true });
  story(
    "WhatsApp approves each variant by itself, so two go for approval. It approves both, and its webhook tells the site.",
  );
  await savedAfter(page, () => page.getByLabel(mailingCopy.hour, { exact: false }).first().selectOption("14"));
  await preview.getByRole("button", { name: copy.textVersions.submit(2) }).click();
  await expect(page.getByRole("button", { name: copy.withdrawTemplate })).toBeVisible();
  const sent = runSql(
    flowDatabase,
    "SELECT meta_name FROM whatsapp_template_variants WHERE status = 'pending' ORDER BY id",
  );
  expect(sent).toHaveLength(2);
  for (const name of sent) await postWhatsAppWebhook(request, BASE, templateStatus(name, "APPROVED"));
  await page.goto(`${BASE}${staffHref.broadcast(id!)}`);
  await expect(templateBox(page)).toBeVisible();
  await inView(tabs.first());
  await frame(page, "Both approved: the template chosen, its words fixed", { window: true });
});

/**
 * A draft text about Saturday's protest to everyone who can be texted; its
 * ID. As `startedBy` leaves it once they've written everyone's words and
 * found where it meets, a map of Parliament Square at its top, with nothing
 * sent to WhatsApp. Or, with nobody named, due tomorrow on a template of
 * two variants WhatsApp approved, as "A text with two variants, written and
 * approved" leaves one: for those who registered for the protest at
 * Parliament, the march's picture, their own words and a reply button; for
 * everyone else, the map and a link to sign up.
 */
function addProtestText(database: string, startedBy?: string): string {
  const by = startedBy ?? "jo@pauseai.uk";
  const title = "Protest this Saturday";
  const variant = (row: Row<"whatsapp_template_variants">, metaName?: string) =>
    addRowTo(database, "whatsapp_template_variants", {
      created_by: by,
      ...(metaName
        ? {
            status: "approved",
            approved_at: sql("now() - interval '1 hour'"),
            meta_name: metaName,
            category: "MARKETING",
            footer: TEXT_PROVIDERS.whatsapp.stopLine,
          }
        : { status: "draft" }),
      ...row,
    });
  const everyone = variant(
    {
      name: startedBy ? null : title,
      body: paragraph({ type: "text", text: "We protest at Parliament on Saturday at noon. Will you join us?" }),
      header: "location",
      buttons: startedBy ? [] : [{ text: "Sign up", url: "https://luma.com/fixture-london-protest" }],
    },
    startedBy ? undefined : "protest_this_saturday",
  );
  const registered = startedBy
    ? undefined
    : variant(
        {
          name: `${title}, for those who registered`,
          body: paragraph({ type: "text", text: "Thank you for registering. See you at noon on Saturday." }),
          header: "image",
          buttons: [{ text: "I'm coming" }],
        },
        "protest_this_saturday_2",
      );
  const template = addRowTo(database, "whatsapp_templates", {
    name: title,
    default_variant_id: everyone.id,
    created_by: by,
    ...(registered && {
      condition: registeredFor("evt-fixture-london-protest"),
      conditional_variant_id: registered.id,
    }),
  });
  const mailing = addRowTo(database, "mailings", {
    provider: "whatsapp",
    title,
    subject: "",
    channel: "text",
    topic: "newsletter",
    also_topics: ["events"],
    filter: { list: "supporters", params: { contact: "text:newsletter:yes text:events:yes" } },
    body: { type: "doc", content: [] },
    created_by: by,
    sent_from: "+447700900000",
    from_name: "PauseAI UK",
    // When a new draft is due, or tomorrow.
    due_at: startedBy ? FIXTURE_NOW : sql("date_trunc('hour', now()) + interval '1 day'"),
    state: "draft",
    template_id: template.id,
  });
  const place = {
    name: "Parliament Square",
    address: "Westminster, London SW1P 3BD",
    latitude: 51.5005,
    longitude: -0.1268,
  };
  addRowTo(database, "broadcast_headers", { mailing_id: mailing.id, variant: "default", place });
  if (registered) {
    const picture = addRowTo(database, "text_pictures", {
      content: readFileSync(join(__dirname, "..", "fixtures", "pictures", "march-banner.png")),
      content_type: "image/png",
      created_by: by,
    });
    // A variant starts as a copy, so it has everyone's place under its picture.
    addRowTo(database, "broadcast_headers", {
      mailing_id: mailing.id,
      variant: "conditional",
      place,
      picture_id: picture.id,
    });
  }
  const id = String(mailing.id);
  if (startedBy) {
    addRowTo(database, "audit_log", {
      actor: by,
      action: "create broadcast",
      details: { id: mailing.id, topics: ["newsletter", "events"], channel: "text" },
    });
    watchedBy(database, id, [[by, "created"]]);
  }
  return id;
}

test("A text with two variants, sent", async ({ page, request, flowDatabase }) => {
  story(
    "A text's two variants are written, and WhatsApp has approved them: for those who registered for the protest at Parliament, the march's picture, their own words and a reply button; for everyone else, a map of where it meets and a link to sign up. Jane registered. Mara, a member, didn't. Scheduled, its page shows both variants, each under who it's for.",
  );
  await importLuma(request, BASE);
  await importCivicrm(request, BASE);
  const id = addProtestText(flowDatabase);
  await logIn(page, flowDatabase);
  await page.goto(`${BASE}${staffHref.broadcast(id!)}`);
  const send = page.getByRole("region", { name: copy.sections.send });
  await send.getByRole("button", { name: copy.schedule(TEXTABLE_MEMBERS, "text") }).click();
  await expect(page.getByRole("button", { name: mailingCopy.unschedule })).toBeVisible();
  const text = page.getByRole("region", { name: copy.textTitle });
  await inView(text);
  await frame(page, "Scheduled: the variant for those who registered, then everyone else's", { window: true });
  story("Its time comes, and it goes. Jane registered, so she gets the picture, her words and the reply button.");
  runSql(flowDatabase, `UPDATE mailings SET due_at = now() - interval '1 hour' WHERE id = ${id}`);
  await runSending(request);
  const got = (number: string) =>
    shownText(
      flowDatabase,
      newestText(number, (one) => "template" in one)!,
    );
  await textFrame(page, OUR_CHAT, got("+447700900001"), "Jane's text: she registered");
  story("Mara didn't, so she gets the map of where it meets, everyone else's words, and the link to sign up.");
  await textFrame(page, OUR_CHAT, got("+447700900123"), "Mara's text: she didn't register");
  story("Each one's copy has its own page, which shows the variant they got.");
  const [copyId] = runSql(
    flowDatabase,
    `SELECT id FROM broadcast_messages WHERE mailing_id = ${id} AND address = '+447700900123'`,
  );
  await page.goto(`${BASE}${staffHref.broadcastCopy(id, copyId)}`);
  await expect(page.getByText(/Will you join us/)).toBeVisible();
  await frame(page, "Mara's copy: everyone else's variant, its link under it");
});

test("A text goes by WhatsApp", async ({ page, request, flowDatabase }) => {
  story(
    "A text's time has come. The sending checks each number with PauseAI Global's records first, then sends each copy by WhatsApp: the template, its first name filled in.",
  );
  const sent = await textSent(request, flowDatabase);
  // A template, as other flows text the same number words of their own at the same time.
  const text = newestText(`+${sent.number}`, (one) => "template" in one)!;
  await textFrame(page, OUR_CHAT, shownText(flowDatabase, text), "The text, as they get it");
  story("WhatsApp's webhook says it was delivered, then read.");
  await postWhatsAppWebhook(request, BASE, statusOf(sent.wamid, sent.number, "delivered"));
  await postWhatsAppWebhook(request, BASE, statusOf(sent.wamid, sent.number, "read", 20));
  await logIn(page, flowDatabase);
  await page.goto(`${BASE}${staffHref.broadcast(sent.id)}`);
  await expect(page.getByRole("heading", { name: copy.recipientsTitle })).toBeVisible();
  await frame(page, "The text, sent and read");
  await page.goto(`${BASE}${staffHref.broadcastCopy(sent.id, sent.copy)}`);
  await expect(page.getByText(/the march meets at 11:00/)).toBeVisible();
  await frame(page, "Their copy, with what WhatsApp reported");
});

test("A reply to a text", async ({ page, request, flowDatabase }) => {
  story(
    "A supporter answers a text in WhatsApp. Its webhook brings the reply to the site, on the text's page, under the copy it answers.",
  );
  const sent = await textSent(request, flowDatabase);
  await postWhatsAppWebhook(
    request,
    BASE,
    messageFrom(sent.number, "wamid.flow-reply", sent.wamid, { text: "Is there step-free access?" }),
  );
  await logIn(page, flowDatabase);
  await page.goto(`${BASE}${staffHref.broadcastCopy(sent.id, sent.copy)}`);
  await expect(page.getByText("Is there step-free access?")).toBeVisible();
  await frame(page, "The reply, as a bubble");
  story(
    "Within a day of their message WhatsApp takes words of ours, so staff answer it here. It goes by WhatsApp, and shows in the thread.",
  );
  await page.getByRole("button", { name: copy.replies.reply }).click();
  const editor = page.getByRole("textbox", { name: copy.replies.answerLabel });
  await expect(editor).toBeFocused();
  await editor.pressSequentially("Yes, there's a lift by the main doors.");
  // The answer at the window's foot.
  await inView(editor, { at: "end" });
  await frame(page, "Writing an answer", { window: true });
  await page.getByRole("button", { name: copy.replies.send }).click();
  await expect(page.getByText(copy.replies.sentBy(staffEmail()))).toBeVisible();
  await frame(page, "The answer, sent");
  // Every flow texts the same fixture supporter, and the outbox is shared: this flow's answer is the one with its words.
  const answer = newestText(
    `+${sent.number}`,
    (text) => "words" in text && text.words.startsWith("Yes, there's a lift"),
  )!;
  await textFrame(page, OUR_CHAT, shownText(flowDatabase, answer), "The answer, as they get it");
});

test("A reply to a text left waiting", async ({ page, request, flowDatabase }) => {
  story(
    "A text has gone. Jo made it and someone else scheduled it, so both watch it. Sam answers texts, so opens it and presses Watch too, in the ⋯ menu at its top right.",
  );
  const sent = await textSent(request, flowDatabase);
  addStaffAccount(flowDatabase, SAM, WITH_SUPPORTERS);
  await logInAsStaff(page, BASE, SAM, staffHref.broadcast(sent.id));
  await openWatching(page);
  await page.getByRole("button", { name: watching.start, exact: true }).click();
  await expect(page.getByRole("button", { name: watching.name(true, 3) })).toBeVisible();
  // The list stays open after Watch, or closes as the page refreshes, by how busy the machine is: it's closed and
  // opened afresh, and the pointer stays on its button, as moving away closes it.
  const button = page.getByRole("button", { name: watching.name(true, 3) });
  await page.keyboard.press("Escape");
  await expect(page.getByText(watching.why.created)).toBeHidden();
  const list = await openBubble(button);
  await expect(list.getByText(watching.why["pressed watch"])).toBeVisible();
  await frame(page, "Sam watching too", { hover: button });
  story(
    "A supporter answers it. WhatsApp lets us answer only within a day, so everyone watching gets an email at once.",
  );
  await postWhatsAppWebhook(
    request,
    BASE,
    messageFrom(sent.number, "wamid.flow-waiting", sent.wamid, { text: "Is there step-free access?" }),
  );
  const words = broadcastsCopy.notifications.repliesWaiting;
  // No other flow's broadcast has this title, so this subject is this flow's.
  const alert = newestEmail((email) => email.Subject === `${words.title("PauseCon doors")} (1)`)!;
  expect(alert.To).toContain(SAM);
  expect(alert.To).toContain("jo@pauseai.uk");
  expect(alert.To).toContain(staffEmail());
  await emailFrame(page, alert, "The email staff get, to the three watching");
  story(
    "On Broadcasts, a strip at the top says a reply waits on the text, its pill saying it's Sam's, and the sidebar counts it beside Broadcasts, both orange, as Sam watches it.",
  );
  await page.goto(`${BASE}${staffHref.broadcasts}`);
  const strip = page.getByRole("list", { name: notificationsCopy.strips.label }).getByRole("listitem");
  await expect(strip).toContainText(words.title("PauseCon doors"));
  await expect(strip.getByText(notificationsCopy.strips.whose.yours(1))).toBeVisible();
  await expect(
    page.getByRole("img", { name: shellCopy.nav.waiting.yours(1), includeHidden: true }).first(),
  ).toBeAttached();
  await frame(page, "Broadcasts, with a reply waiting");
});

test("A reaction to a text, and a photo", async ({ page, request, flowDatabase }) => {
  story(
    "A supporter reacts to a text with a thumbs up. WhatsApp's webhook says which message it's to and the emoji, so it shows on our text, as WhatsApp shows it, and in the thread as a reply, for staff to check as any other.",
  );
  const sent = await textSent(request, flowDatabase);
  await postWhatsAppWebhook(request, BASE, reactionFrom(sent.number, "wamid.flow-reaction", sent.wamid, "👍"));
  await logIn(page, flowDatabase);
  await page.goto(`${BASE}${staffHref.broadcastCopy(sent.id, sent.copy)}`);
  await expect(page.getByText(copy.replies.historyTheyReacted("👍"), { exact: true })).toBeVisible();
  await frame(page, "Their thumbs up, on our text");
  story("They take the reaction back, which WhatsApp tells us too. It leaves our text, and the thread says so.");
  await postWhatsAppWebhook(request, BASE, reactionFrom(sent.number, "wamid.flow-unreact", sent.wamid, undefined, 2));
  await page.goto(page.url());
  await expect(page.getByText(copy.replies.historyReactionRemoved, { exact: true })).toBeVisible();
  await frame(page, "The reaction, taken back");
  story(
    "Then they send a photo with a caption. The site keeps the caption and says a photo came with it, which it can't show.",
  );
  await postWhatsAppWebhook(
    request,
    BASE,
    messageFrom(sent.number, "wamid.flow-photo", sent.wamid, { photo: "Our banner from last time" }, 3),
  );
  await page.goto(page.url());
  await expect(page.getByText("Our banner from last time")).toBeVisible();
  await frame(page, "A photo's caption");
});

test("Reacting to a reply to a text", async ({ page, request, flowDatabase }) => {
  story(
    "A supporter thanks us for a text in WhatsApp. Beside their latest message is a smiley, as on WhatsApp Web, which opens a few emoji staff can put on it.",
  );
  const sent = await textSent(request, flowDatabase);
  await postWhatsAppWebhook(
    request,
    BASE,
    messageFrom(sent.number, "wamid.flow-thanks", sent.wamid, { text: "Thanks, see you there!" }),
  );
  await logIn(page, flowDatabase);
  await page.goto(`${BASE}${staffHref.broadcastCopy(sent.id, sent.copy)}`);
  const smiley = page.getByRole("button", { name: copy.replies.react });
  const emoji = (name: string) => page.getByRole("group", { name: copy.replies.react }).getByRole("button", { name });
  await expect(smiley).toBeVisible();
  await frame(page, "Their thanks, the smiley beside it");
  await smiley.click();
  await expect(emoji("👍")).toBeVisible();
  await frame(page, "The emoji, open");
  story(
    "A thumbs up is all it needs. It goes to their message by WhatsApp and shows on it, as WhatsApp shows one. Under the conversation, who put it there; and the reply is settled, as an answer would settle it.",
  );
  await emoji("👍").click();
  // The line under the conversation, which names who; not the history's "We reacted".
  const ours = page.getByText(new RegExp(`^${staffEmail()} reacted 👍`));
  await expect(ours).toBeVisible();
  await expect(page.getByRole("button", { name: copy.replies.nothing })).toHaveCount(0);
  await frame(page, "Our thumbs up on their message, the reply settled");
  story("Pressing it again takes ours away. The reply stays settled.");
  await smiley.click();
  await emoji("👍").click();
  await expect(ours).toHaveCount(0);
  await frame(page, "Ours taken away");
});

/** A reply to a text, answered from its thread: the text, and WhatsApp's ID for our answer. */
async function textAnswered(page: Page, request: APIRequestContext, database: string) {
  const sent = await textSent(request, database);
  await postWhatsAppWebhook(
    request,
    BASE,
    messageFrom(sent.number, `wamid.flow-reply-${sent.copy}`, sent.wamid, { text: "Is there step-free access?" }),
  );
  await logIn(page, database);
  await page.goto(`${BASE}${staffHref.broadcastCopy(sent.id, sent.copy)}`);
  await page.getByRole("button", { name: copy.replies.reply }).click();
  await page.getByRole("textbox", { name: copy.replies.answerLabel }).fill("Yes, there's a lift by the main doors.");
  await page.getByRole("button", { name: copy.replies.send }).click();
  await expect(page.getByText(copy.replies.sentBy(staffEmail()))).toBeVisible();
  const [answer] = runSql(database, "SELECT message_id FROM sends WHERE broadcast_answer_id IS NOT NULL");
  return { ...sent, answer: answer! };
}

test("Our answer to a text, read", async ({ page, request, flowDatabase }) => {
  story(
    "Staff answer a reply to a text from its thread, as in the flow before. WhatsApp's webhook says the text was read, and then that the answer was delivered and read too.",
  );
  const sent = await textAnswered(page, request, flowDatabase);
  await postWhatsAppWebhook(request, BASE, statusOf(sent.wamid, sent.number, "read", 20));
  await postWhatsAppWebhook(request, BASE, statusOf(sent.answer, sent.number, "delivered", 30));
  await postWhatsAppWebhook(request, BASE, statusOf(sent.answer, sent.number, "read", 40));
  story("Each bubble of ours has its ticks, as WhatsApp shows them: two blue ones once read.");
  // A fresh load, not a reload: a reload puts back the scroll from answering, wherever the page has got to by then.
  await page.goto(page.url());
  await expect(page.getByRole("img", { name: copy.events.read })).toHaveCount(2);
  await frame(page, "The text and our answer, both read");
});

test("Our answer to a text fails", async ({ page, request, flowDatabase }) => {
  story(
    "Staff answer a reply to a text from its thread. WhatsApp takes the answer, then its webhook says it couldn't deliver it, and why.",
  );
  const sent = await textAnswered(page, request, flowDatabase);
  await postWhatsAppWebhook(
    request,
    BASE,
    statusOf(sent.answer, sent.number, "failed", 30, { code: 131026, title: "Message undeliverable" }),
  );
  story(
    "Their reply is back for staff to deal with, as no one has: under our answer, why it didn't go, and the buttons again, at the foot of the thread.",
  );
  await reload(page);
  const undelivered = page.getByText(copy.replies.undelivered("Message undeliverable"));
  await expect(undelivered).toBeVisible();
  // The reload puts the window back about where it was, but where differs between runs as the page
  // grows under it, so the frame is of a place of its own: why it didn't go, in the middle, once the
  // page has hydrated and done what it does to the scroll.
  await hydrated(page);
  await inView(undelivered);
  await frame(page, "Our answer, which WhatsApp couldn't deliver, and their reply to deal with again", {
    window: true,
  });
  story("On the text's page, the copy is to check again, so staff can find it.");
  await page.goto(`${BASE}${staffHref.broadcast(sent.id)}`);
  await expect(page.getByRole("link", { name: `1 ${lettersCopy.copyStates.counts.look}` })).toBeVisible();
  await frame(page, "The text, its copy to check again");
});

test("Stop, replied in WhatsApp", async ({ page, request, flowDatabase }) => {
  story(
    "A supporter replies STOP to a text, as its footer says. WhatsApp's webhook tells the site, which stops texts on that text's topics to their number.",
  );
  const sent = await textSent(request, flowDatabase);
  await postWhatsAppWebhook(request, BASE, messageFrom(sent.number, "wamid.flow-stop", sent.wamid, { text: "STOP" }));
  story("The site answers in WhatsApp, saying what stopped, with a link to their contact preferences.");
  // The outbox is shared with the other flows: the answer to STOP is the text with the contact preferences' link.
  const answer = newestText(
    `+${sent.number}`,
    (text) => "words" in text && text.words.includes("/contact-preferences/"),
  )!;
  await textFrame(page, OUR_CHAT, shownText(flowDatabase, answer), "The answer to their STOP");
  story("The link opens their number's texts and calls alone: no email, as the link went only to the number.");
  const link = new URL(shownText(flowDatabase, answer).words.match(/https?:\/\/\S+/)![0]);
  await page.goto(`${BASE}${link.pathname}`);
  await expect(page.getByRole("heading", { name: settingsCopy.settings.title })).toBeVisible();
  await frame(page, "Their contact preferences, from the link");
  await logIn(page, flowDatabase);
  await page.goto(`${BASE}${staffHref.broadcastCopy(sent.id, sent.copy)}`);
  await expect(page.getByText(stateWords.tags["opted-out:whatsapp-reply"]!).first()).toBeVisible();
  await frame(page, "Their copy, stopped");
  story("Their page shows the stop of that topic's texts, and that it came from WhatsApp.");
  const [supporter] = runSql(flowDatabase, `SELECT supporter_id FROM broadcast_messages WHERE id = ${sent.copy}`);
  await page.goto(`${BASE}${staffHref.supporter(supporter)}`);
  await expect(page.getByText(supportersCopy.supporters.detail.permissions.sources.whatsapp!).first()).toBeVisible();
  await frame(page, "Their page, texts stopped");
});

test("WhatsApp's keys", async ({ page, flowDatabase }) => {
  story(
    "PauseAI UK's texts go by WhatsApp, so its Keys page has a card for WhatsApp: the access token, and the WhatsApp account it's for. Asked with them, WhatsApp says our number.",
  );
  addStaffAccount(flowDatabase, staffEmail(), ["admin"]);
  await logInAsStaff(page, BASE, staffEmail(), staffHref.keys);
  const card = page.getByRole("region", { name: /^WhatsApp/ });
  await expect(card.getByRole("link", { name: "07700 900000" })).toBeVisible();
  await inView(card);
  await frame(page, "WhatsApp's card, connected to our number");
});

test("A number WhatsApp can't reach", async ({ page, request, flowDatabase }) => {
  story(
    "A text goes, but WhatsApp's webhook says it couldn't deliver it: the number isn't on WhatsApp, or they haven't accepted its latest terms, or their app is too old. Texts skip the number for two months.",
  );
  const sent = await textSent(request, flowDatabase);
  await postWhatsAppWebhook(
    request,
    BASE,
    statusOf(sent.wamid, sent.number, "failed", 30, { code: 131026, title: "Message undeliverable" }),
  );
  await logIn(page, flowDatabase);
  await page.goto(`${BASE}${staffHref.broadcastCopy(sent.id, sent.copy)}`);
  await expect(page.getByText(stateWords.tags["unreached:unreachable"]!).first()).toBeVisible();
  await frame(page, "Their copy, which didn't reach them");
  story("The next text, on the same template, skips the number.");
  const [next] = runSql(
    flowDatabase,
    `INSERT INTO mailings (title, subject, audience, channel, provider, topic, filter, body, created_by, sent_from,
       from_name, due_at, state, template_id)
     SELECT 'Doors open at ten', subject, audience, channel, provider, topic, filter, body, created_by, sent_from,
       from_name, now() - interval '1 hour', 'scheduled', template_id FROM mailings WHERE id = ${sent.id}
     RETURNING id`,
  );
  addRowTo(flowDatabase, "audit_log", {
    actor: staffEmail(),
    action: "schedule broadcast",
    details: { id: Number(next), recipients: TEXTABLE },
  });
  watchedBy(flowDatabase, next, [
    ["jo@pauseai.uk", "created"],
    [staffEmail(), "scheduled"],
  ]);
  await runSending(request);
  story("The number is listed with the supporters' blocked addresses, and says when texts try it again.");
  await page.goto(`${BASE}${staffHref.blockedAddresses}`);
  const row = page.getByRole("row").filter({ hasText: emailCopy.emails.kinds["unreachable"] });
  await expect(row).toBeVisible();
  await frame(page, "The number, with the blocked addresses");
  story("Staff filter the list to the numbers WhatsApp couldn't reach: its causes are under email and text.");
  const causes = (await openBubble(page.getByRole("button", { name: staffVocabulary.filters.add })))
    .locator("details")
    .filter({ has: page.locator("summary", { hasText: emailCopy.emails.columns.kind }) });
  await openGroup(causes.locator("summary"));
  await frame(page, "The causes, by email and text");
  await causes.getByRole("link", { name: emailCopy.emails.kinds["unreachable"], exact: true }).click();
  await expect(page).toHaveURL(/kind=unreachable/);
  await expect(row).toBeVisible();
  await frame(page, "Only numbers not on WhatsApp");
  story(
    "The row names the text WhatsApp couldn't deliver, and Times blocked counts the one skipped since, so its History has nothing more.",
  );
  await expect(row.getByText(emailCopy.emails.history.none)).toBeVisible();
  await frame(page, "The number's count, and no more history");
  story("They know she's on WhatsApp now, so they unblock it, saying why. The next text tries it again.");
  await openBubble(row.getByRole("button", { name: emailCopy.emails.unblockOpen }));
  await row.getByLabel(emailCopy.emails.note).fill("She's on WhatsApp now");
  await frame(page, "Why they're unblocking it");
  await row.getByRole("button", { name: emailCopy.emails.unblock, exact: true }).click();
  await expect(page.getByText(emailCopy.emails.noBlocks)).toBeVisible();
  await frame(page, "No numbers left");
});

test("Changing who a broadcast goes to", async ({ page, request, flowDatabase }) => {
  story(
    "On a draft to everyone on the list, Narrow down opens the supporters list choosing for it: the dark strip at the top naming the draft, and the dark bar at the foot.",
  );
  await importLuma(request, BASE);
  await logIn(page, flowDatabase);
  await startFromList(page, EMAIL, EMAILABLE);
  await savedAfter(page, () => page.getByLabel(copy.subject).fill("Change me"));
  const draft = page.url();
  await page.getByRole("link", { name: copy.narrowDown }).click();
  await expect(page.getByText(copy.choosing("Change me"))).toBeVisible();
  const bar = page.getByRole("region", { name: copy.choosingLabel });
  await expect(bar).toBeVisible();
  await expect(page.getByRole("button", { name: copy.broadcastButton(EMAILABLE) })).toHaveCount(0);
  await frame(page, "The list, choosing for the draft", { window: true });
  story("There are no ticks: they narrow the filters, here to one search, and the bar counts who that finds.");
  const url = new URL(page.url());
  url.searchParams.set("q", "fixture");
  await page.goto(url.toString());
  await expect(bar.getByRole("button", { name: copy.useThese(EMAILABLE) })).toBeVisible();
  await frame(page, "Narrowed", { window: true });
  story(
    "The Consent is the broadcast's own: its chip has a padlock and doesn't open, as it's changed in the broadcast.",
  );
  // The locked chip, found by its tip's words: the tip, at the page's foot, says what describes the chip.
  const tipId = await page
    .getByRole("tooltip", { includeHidden: true })
    .filter({ hasText: supportersCopy.consentLocked })
    .first()
    .getAttribute("id");
  const locked = page.locator(`[aria-describedby="${tipId}"]`);
  await showTip(locked);
  await frame(page, "The Consent, locked", { window: true, hover: locked });
  story(
    "Except offers the lists all the same, as leaving some out only narrows it: here those we can text Updates + Luma, who'll get a text instead.",
  );
  const { lists } = supportersCopy.supporters.filters;
  const except = await openBubble(page.getByRole("button", { name: staffVocabulary.filters.except }));
  await openGroup(
    except.locator("summary", { hasText: new RegExp(`^${supportersCopy.supporters.columns.subscriptions}$`) }),
  );
  // By text: email's is the broadcast's own, so not offered. From the keyboard: on a phone the next group's
  // heading, held at the menu's foot, sits over it.
  await except.getByRole("link", { name: lists["updates-luma"], exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/contact=%21text%3Anewsletter%3Ayes(\+|%20)text%3Aevents%3Ayes/);
  const leftOut = staffVocabulary.filters.notChip(
    supportersCopy.supporters.filters.wayChips.text,
    lists["updates-luma"],
  );
  await expect(page.getByRole("button", { name: leftOut })).toBeVisible();
  await frame(page, "Those we can text, left out", { window: true });
  story("The orange button keeps them for the draft.");
  await bar.getByRole("button", { name: /^Use these/ }).click();
  await expect(page).toHaveURL(draft);
  const who = page.getByRole("list", { name: mailingsCopy.mailingPages.whoLabel });
  await expect(who).toContainText("fixture");
  await expect(who).toContainText(leftOut);
  await frame(page, "The draft, to those found");
  story("A pill too long for its width is cut with “…”. Pointed at, its tip shows its whole words.");
  const long = who.getByRole("listitem").filter({ hasText: leftOut }).locator("[aria-describedby]");
  await showTip(long);
  await frame(page, "A long pill's tip", { window: true, hover: long });
  story("Narrowed, the button is Change who. Cancel at the top goes back and changes nothing.");
  await page.getByRole("link", { name: mailingCopy.changeWho }).click();
  await press(page.getByRole("link", { name: copy.choosingCancel }));
  await expect(page).toHaveURL(draft);
});

test("An email sent", async ({ page, request, flowDatabase }) => {
  story(
    "An email has gone. The list says how it went, and its page has the counts, the email and everyone it went to.",
  );
  await importLuma(request, BASE);
  const sent = await sentBroadcast(request, flowDatabase, "email", "Thank you for marching");
  await logIn(page, flowDatabase);
  await page.goto(`${BASE}${staffHref.broadcasts}`);
  await frame(page, "The list, one sent");
  await page.getByRole("link", { name: "Thank you for marching" }).first().click();
  await expect(page.getByRole("heading", { name: copy.recipientsTitle })).toBeVisible();
  await frame(page, "The email's page");
  // A phone has no room for the column of when each last changed, so shows that under how each went, with no heading to sort by.
  if (test.info().project.name !== "phone") {
    story("Its recipients are listed by name. A heading sorts them by when each last changed, the newest first.");
    const changed = page.getByRole("link", { name: copy.columns.changed, exact: true });
    await changed.click();
    await expect(page.locator("th", { has: changed })).toHaveAttribute("aria-sort", "descending");
    await frame(page, "Sorted by when each last changed");
  }
  story("A count shows those it counts.");
  await page.getByRole("link", { name: new RegExp(`\\d+ ${stateWords.counts.sent}`) }).click();
  await expect(page.getByRole("heading", { name: stateWords.tabs.sent })).toBeVisible();
  await frame(page, "Those sent");
  story(
    "Each recipient leads to their copy: the email as they got it, and when it was sent. Gmail says no more of an email once it's gone.",
  );
  await page.goto(`${BASE}${staffHref.broadcastCopy(sent.id, sent.copy)}`);
  await expect(page.getByRole("heading", { name: copy.threadTitle })).toBeVisible();
  await frame(page, "The thread");
  story("The supporter's page lists the broadcast.");
  const [supporter] = runSql(flowDatabase, `SELECT supporter_id FROM broadcast_messages WHERE id = ${sent.copy}`);
  await page.goto(`${BASE}${staffHref.supporter(supporter)}`);
  // The heading near the window's top, so the list under it shows.
  await inView(page.getByRole("heading", { name: copy.supporterTitle }), { at: "start", below: 24 });
  await frame(page, "On the supporter's page", { window: true });
});

test("Copying a broadcast", async ({ page, request, flowDatabase }) => {
  story("An email has gone. Copy broadcast, in the ⋯ menu at the top right of its page, starts the next one from it.");
  await importLuma(request, BASE);
  const sent = await sentBroadcast(request, flowDatabase, "email", "Thank you for marching");
  await logIn(page, flowDatabase);
  await page.goto(`${BASE}${staffHref.broadcast(sent.id)}`);
  await expect(page.getByRole("button", { name: copy.copyBroadcast })).toBeVisible();
  await frame(page, "The email's page, Copy broadcast at its top right");
  story("Pressed, it opens a new draft to the same people, with the same words, to change and send.");
  await page.getByRole("button", { name: copy.copyBroadcast }).click();
  await expect(page).not.toHaveURL(new RegExp(`${staffHref.broadcast(sent.id)}$`));
  await expect(page).toHaveURL(/\/staff\/supporters\/broadcasts\/\d+$/);
  await expect(page.getByLabel(mailingsCopy.mailingPages.subject)).toHaveValue("Thank you for marching");
  await frame(page, "The copy, a draft");
});

test("Watching a broadcast", async ({ page, request, flowDatabase }) => {
  story(
    "An email has gone. Jo made it, so Jo watches it: emails about it go to them. The top right of its page says quietly how many watch it.",
  );
  await importLuma(request, BASE);
  const sent = await sentBroadcast(request, flowDatabase, "email", "Thank you for marching");
  await logIn(page, flowDatabase);
  await page.goto(`${BASE}${staffHref.broadcast(sent.id)}`);
  const fact = page.getByRole("button", { name: watching.name(false, 1) });
  await expect(fact).toBeVisible();
  await frame(page, "How many watch, at the top right");
  story("Pointed at, it lists who's watching, and why.");
  await openBubble(fact);
  await expect(page.getByText(watching.why.created)).toBeVisible();
  // The pointer stays on it, so the list stays open for Watch, as moving away closes it.
  await frame(page, "Who's watching", { hover: fact });
  story("Watch, at the foot of that list, adds them, and the list, still open, says they're watching, with Jo.");
  await page.getByRole("button", { name: watching.start, exact: true }).click();
  await expect(page.getByRole("button", { name: watching.name(true, 2) })).toBeVisible();
  await expect(page.getByText(watching.why["pressed watch"])).toBeVisible();
  await frame(page, "Watching, with Jo");
});

test("A text sent", async ({ page, request, flowDatabase }) => {
  story("A text has gone. Its page shows the bubble where an email's shows the email, and how many read it.");
  await importLuma(request, BASE);
  const sent = await sentBroadcast(request, flowDatabase, "text", "March day: where to meet");
  await logIn(page, flowDatabase);
  await page.goto(`${BASE}${staffHref.broadcast(sent.id)}`);
  await expect(page.getByText(copy.textTitle)).toBeVisible();
  await frame(page, "The text's page");
  story("Each recipient's copy shows the text as it reached them on WhatsApp.");
  await page.goto(`${BASE}${staffHref.broadcastCopy(sent.id, sent.copy)}`);
  await expect(page.getByText(/the march meets at 11:00/)).toBeVisible();
  await frame(page, "The text as they got it");
});

test("A text partly sent", async ({ page, request, flowDatabase }) => {
  story(
    "A text is going out. WhatsApp turned one copy away for now, as that person has had too many marketing messages lately, so it's tried again a day later. Another hasn't had its turn yet.",
  );
  await peopleOnLuma(request, flowDatabase, 3);
  const sent = { id: addDueText(flowDatabase, "Lobby day: bring a friend", "jo@pauseai.uk") };
  // As sending leaves it part-way, which no run does in a flow's time: Person 1's copy delivered, Person 2's held
  // by WhatsApp till tomorrow, and Person 3's not yet taken.
  runSql(
    flowDatabase,
    `UPDATE mailings SET state = 'sending' WHERE id = ${sent.id};
     WITH people AS (SELECT k.supporter_id AS id, split_part(split_part(p.email, '@', 1), 'person', 2)::int AS n
       FROM luma_people p JOIN supporter_links k ON k.luma_user_id = p.user_id WHERE p.email LIKE 'person%@example.com'),
     c AS (
       INSERT INTO broadcast_messages (mailing_id, supporter_id, address, status, merge_values, sent_at, not_before)
       SELECT ${sent.id}, p.id, '+4477009004' || lpad(p.n::text, 2, '0'),
         CASE WHEN p.n = 1 THEN 'delivered' ELSE 'scheduled' END,
         json_build_object('name', 'Person ' || p.n, 'place', 'Leeds', 'values', json_build_object('firstName', 'Person'), 'meets', '[]'::json),
         CASE WHEN p.n = 1 THEN now() - interval '50 minutes' END,
         CASE WHEN p.n = 2 THEN now() + interval '1 day' END
       FROM people p RETURNING id, status, address, sent_at),
     s AS (
       INSERT INTO sends (at, purpose, provider, went_as, from_address, address, outcome, message_id, broadcast_message_id)
       SELECT sent_at, 'broadcast', 'whatsapp', 'whatsapp', '+447700900000', address, 'sent', 'wamid.flow-partly-1', id
       FROM c WHERE sent_at IS NOT NULL RETURNING id)
     INSERT INTO send_events (send_id, kind, at) SELECT id, 'delivered', now() - interval '49 minutes' FROM s`,
  );
  await logIn(page, flowDatabase);
  await page.goto(`${BASE}${staffHref.broadcast(sent.id)}`);
  await expect(page.getByText(copy.textTitle)).toBeVisible();
  await frame(page, "The text's page, two still to go");
  story("The held count lists who WhatsApp held, and when each is tried again.");
  await page.getByRole("link", { name: `1 ${stateWords.counts.held}` }).click();
  await expect(page.getByRole("heading", { name: stateWords.tabs.held })).toBeVisible();
  await frame(page, "Those held by WhatsApp");
  story(
    "The other copy goes. Now the delayed one is all that's left, so nothing is going out till it's tried again. The page says so, and its bar goes grey.",
  );
  runSql(
    flowDatabase,
    `UPDATE broadcast_messages SET status = 'sent', sent_at = now()
     WHERE mailing_id = ${sent.id} AND status = 'scheduled' AND not_before IS NULL`,
  );
  await page.goto(`${BASE}${staffHref.broadcast(sent.id)}`);
  await expect(page.getByText(/^WhatsApp has delayed the last text/)).toBeVisible();
  await frame(page, "The text's page, waiting for the delayed one");
  story("The list of broadcasts says the same of it, in place of Sending now.");
  await page.goto(`${BASE}${staffHref.broadcasts}`);
  await expect(page.getByText(copy.paused.word, { exact: true })).toBeVisible();
  await frame(page, "The list, with the text waiting");
});

/** The fixture's protest, on Luma, and how many are going to it: four, two of them on none of our lists. */
const PROTEST = "evt-fixture-london-protest";
const GOING = 4;
const GOING_OFF_LISTS = 2;
const going = supportersCopy.supporters.detail.permissions.going;

test("An event message", async ({ page, request, flowDatabase }) => {
  story(
    "Staff need to tell everyone going to the protest where to meet. A broadcast under a list would miss those going who never asked for our updates. So from New broadcast, by email, they choose the last list, Going to events. Its ? says what it is.",
  );
  await importLuma(request, BASE);
  connectGmail(flowDatabase, HELLO);
  await logIn(page, flowDatabase);
  await page.goto(`${BASE}${staffHref.newBroadcast}`);
  await page
    .getByRole("radiogroup", { name: copy.consentChannel })
    .getByRole("radio", { name: copy.channels.email })
    .click();
  const lists = page.getByRole("group", { name: copy.facts.list });
  const bubble = await openBubble(
    lists.getByRole("button", { name: supportersCopy.supporters.detail.permissions.listHelp(going.name) }),
  );
  await expect(bubble.getByText(going.about)).toBeVisible();
  await frame(page, "The lists, with what Going to events means");
  await page.keyboard.press("Escape");

  story("Choosing it makes the draft. It has no event yet, so it's to no one, and says to choose one.");
  await lists.getByRole("radio", { name: going.name, exact: true }).click();
  await expect(page).toHaveURL(/\/staff\/supporters\/broadcasts\/\d+$/);
  await expect(page.getByText(copy.willGetGoing(0, 0, "email", 0))).toBeVisible();
  await expect(page.getByText(copy.problems["no-events"])).toBeVisible();
  await frame(page, "The new event message, with no event yet");

  story("Choose events opens the supporters list, choosing for the draft. Its Event filter picks the protest.");
  const draft = page.url();
  await page.getByRole("link", { name: copy.chooseEvents }).click();
  const bar = page.getByRole("region", { name: copy.choosingLabel });
  await expect(bar).toBeVisible();
  const url = new URL(page.url());
  url.searchParams.set("event", PROTEST);
  await page.goto(url.toString());
  await expect(bar.getByRole("button", { name: copy.useThese(GOING) })).toBeVisible();
  await frame(page, "The list, with those going to the protest", { window: true });

  story(
    "Use these goes back to the draft. It counts everyone going, and says how many of them are on none of our lists, whom no other broadcast reaches.",
  );
  await bar.getByRole("button", { name: copy.useThese(GOING) }).click();
  await expect(page).toHaveURL(draft);
  await expect(page.getByText(copy.willGetGoing(GOING, GOING_OFF_LISTS, "email", 1))).toBeVisible();
  await expect(page.getByText(copy.problems["no-events"])).toHaveCount(0);
  await frame(page, "The event message, to everyone going to the protest");

  story(
    "They write it, and send themselves a test. Its foot names the event, with its page on Luma, and says cancelling there stops these.",
  );
  await page.getByLabel(copy.subject).fill("Where to meet on Saturday");
  const words = page.getByRole("textbox", { name: copy.emailLabel });
  await caretInEmpty(words, 1);
  await savedAfter(page, () => page.keyboard.type("We meet at the statue at 12:45."));
  const preview = page.getByRole("region", { name: copy.sections.preview });
  await preview.getByRole("button", { name: copy.sendTest }).click();
  await expect(preview.getByText(copy.testSent(staffEmail()))).toBeVisible();
  const email = newestEmail((one) => one.To.includes(`<${staffEmail()}>`))!;
  expect(email.TextBody).toContain("https://luma.com/fixture-london-protest");
  await emailFrame(page, email, "The test copy, with an event message's foot");

  story("They pick a time and schedule it, to all four.");
  await savedAfter(page, () => page.getByLabel(mailingCopy.hour, { exact: false }).selectOption("14"));
  const send = page.getByRole("region", { name: copy.sections.send });
  await send.getByRole("button", { name: copy.schedule(GOING, "email") }).click();
  await expect(page.getByRole("button", { name: mailingCopy.unschedule })).toBeVisible();
  await frame(page, "The event message, scheduled");
});

test("An event message goes", async ({ page, request, flowDatabase }) => {
  story(
    "An event message's time has come. The hourly sending sends a copy to everyone still going to the protest, without asking PauseAI Global's records who has opted out. Sam never asked for our updates, and gets it all the same, as he's going.",
  );
  await importLuma(request, BASE);
  connectGmail(flowDatabase, HELLO);
  const id = String(
    addRowTo(flowDatabase, "mailings", {
      title: "Where to meet",
      subject: "Where to meet",
      to_going: true,
      filter: { list: "supporters", params: { event: PROTEST } },
      body: WORDS,
      created_by: "jo@pauseai.uk",
      sent_from: "hello@pauseai.uk",
      from_name: "PauseAI UK",
      due_at: sql("now() - interval '1 hour'"),
      state: "scheduled",
    }).id,
  );
  watchedBy(flowDatabase, id, [["jo@pauseai.uk", "created"]]);
  await runSending(request);
  const email = newestEmail((one) => one.Subject === "Where to meet" && one.To.endsWith("<sam.fixture@example.com>"))!;
  await emailFrame(page, email, "Sam's copy");

  story(
    "Its page says it went to those going to events, by email, and lists the four it went to. Dee, who declined, isn't one.",
  );
  await logIn(page, flowDatabase);
  await page.goto(`${BASE}${staffHref.broadcast(id!)}`);
  await expect(page.getByRole("heading", { name: copy.recipientsTitle })).toBeVisible();
  await expect(page.getByText(copy.onList(going.name, "email"))).toBeVisible();
  await expect(page.getByText("Dee Clined")).toHaveCount(0);
  await frame(page, "The event message, sent");
});

test("A rolling event message", async ({ page, request, flowDatabase }) => {
  story(
    "Staff want everyone going to the protest to get a reminder a day after they sign up, until early November. Two signed up weeks ago, one an hour ago. The draft is written; in When, they choose Rolling. Until starts on the day of the protest, so it adds no one after it.",
  );
  await importLuma(request, BASE);
  connectGmail(flowDatabase, HELLO);
  runSql(
    flowDatabase,
    `UPDATE luma_guests SET registered_at = CASE WHEN user_id = (SELECT min(user_id) FROM luma_guests WHERE event_id = '${PROTEST}')
       THEN timestamptz '2026-10-16T11:00:00Z' ELSE timestamptz '2026-09-20T10:00:00Z' END
     WHERE event_id = '${PROTEST}'`,
  );
  const id = String(
    addRowTo(flowDatabase, "mailings", {
      title: "Write to your MP",
      subject: "Write to your MP",
      to_going: true,
      filter: { list: "supporters", params: { event: PROTEST } },
      body: WORDS,
      created_by: "jo@pauseai.uk",
      sent_from: "hello@pauseai.uk",
      from_name: "PauseAI UK",
      provider: "gmail",
      state: "draft",
    }).id,
  );
  await logIn(page, flowDatabase);
  await page.goto(`${BASE}${staffHref.broadcast(id!)}`);
  const when = page.getByRole("region", { name: copy.sections.when });
  await savedAfter(page, () => when.getByRole("tab", { name: copy.rolling.name }).click());
  await expect(when.getByRole("button", { name: copy.rolling.lastDay })).not.toHaveText(copy.rolling.noLastDay);
  await inView(when);
  await frame(page, "When, rolling, until the protest's day", { window: true });

  story(
    "They choose an earlier last day. Send says how many get it immediately, those who signed up over a day ago, and that each person after gets it a day after they sign up, until that day.",
  );
  await savedAfter(page, () => chooseDay(when.getByRole("button", { name: copy.rolling.lastDay }), "2026-11-06"));
  const send = page.getByRole("region", { name: copy.sections.send });
  await expect(send.getByText(copy.rolling.untilDay("Fri 6 Nov 2026"))).toBeVisible();
  await inView(send);
  await frame(page, "When and Send, until early November", { window: true });

  story("Above, To says how many it emails immediately, and that others get it later.");
  const to = page.getByRole("region", { name: copy.sections.who });
  await expect(to.getByText(/immediately, and others later/)).toBeVisible();
  await inView(to);
  await frame(page, "To, as it starts and after", { window: true });

  story("They schedule it. The next sending starts it, sending to those past their day.");
  await send.getByRole("button", { name: /^Schedule/ }).click();
  await expect(page.getByRole("button", { name: mailingCopy.unschedule })).toBeVisible();
  await runSending(request);
  await page.goto(`${BASE}${staffHref.broadcast(id!)}`);
  await expect(page.getByText(copy.rolling.name, { exact: true })).toBeVisible();
  await expect(page.getByText("Dee Clined")).toHaveCount(0);
  await frame(page, "The event message, adding people");

  story(
    "Dee asked to come weeks ago and was declined, so the filter didn't find her. Now the protest's host approves her. She's long past her day, so the next sending finds her and emails her, and nobody it reached already gets it again.",
  );
  runSql(
    flowDatabase,
    `UPDATE luma_guests SET approval_status = 'approved' WHERE event_id = '${PROTEST}' AND user_id = '${DEE}'`,
  );
  await runSending(request);
  const email = newestEmail(
    (one) => one.Subject === "Write to your MP" && one.To.endsWith("<declined.fixture@example.com>"),
  )!;
  await emailFrame(page, email, "Dee's copy");
  expect(runSql(flowDatabase, `SELECT count(*) FROM broadcast_messages WHERE mailing_id = ${id}`)).toEqual(["4"]);

  story("Its page now lists Dee among those it went to, and it's still adding people.");
  await page.goto(`${BASE}${staffHref.broadcast(id!)}`);
  await expect(page.getByText("Dee Clined")).toBeVisible();
  await frame(page, "The event message, with Dee added");
});

/** Dee, whom the protest's host declined (the Luma fixture's usr-fixture-4). */
const DEE = "usr-fixture-4";

/** An email to those who follow the calendar, scheduled for an hour ago, as scheduling leaves one; its ID. */
function addDue(database: string, title: string, scheduledBy: string): string {
  const mailing = addRowTo(database, "mailings", {
    title,
    subject: title,
    topic: "events",
    filter: { list: "supporters", params: { contact: "email:events:yes" } },
    body: WORDS,
    created_by: "jo@pauseai.uk",
    sent_from: "hello@pauseai.uk",
    from_name: "PauseAI UK",
    due_at: sql("now() - interval '1 hour'"),
    state: "scheduled",
  });
  const id = String(mailing.id);
  addRowTo(database, "audit_log", {
    actor: scheduledBy,
    action: "schedule broadcast",
    details: { id: mailing.id, recipients: EMAILABLE },
  });
  watchedBy(database, id, [
    ["jo@pauseai.uk", "created"],
    [scheduledBy, "scheduled"],
  ]);
  return id;
}

/** The hourly sending, as its schedule runs it. */
async function runSending(request: APIRequestContext) {
  const res = await request.post(`${BASE}/api/cron/send-mailings`, {
    headers: { Authorization: "Bearer fixture-cron-secret" },
  });
  if (!res.ok()) throw new Error(`Sending failed: ${res.status()} ${await res.text()}`);
}

test("An email broadcast goes", async ({ page, request, flowDatabase }) => {
  story(
    "An email's time has come. The hourly sending checks each address with PauseAI Global's records first, then sends each copy by hello@'s Gmail, with its own unsubscribe link at the foot and in its headers.",
  );
  await importLuma(request, BASE);
  await importCivicrm(request, BASE);
  connectGmail(flowDatabase, HELLO);
  const id = addDue(flowDatabase, "Stall on Saturday", staffEmail());
  await runSending(request);
  // One supporter's copy, picked by address, as the email goes to many.
  const email = newestEmail(
    (one) => one.Subject === "Stall on Saturday" && one.To.endsWith("<jane.fixture@example.com>"),
  )!;
  await emailFrame(page, email, "A supporter's copy");
  story("Its page counts what was delivered, failed and stopped, and the replies.");
  await logIn(page, flowDatabase);
  await page.goto(`${BASE}${staffHref.broadcast(id!)}`);
  await expect(page.getByRole("heading", { name: copy.recipientsTitle })).toBeVisible();
  await frame(page, "The email, sent");
});

test("An email that takes more than a day", async ({ page, request, flowDatabase }) => {
  story(
    "hello@'s Gmail sends up to 1,800 emails a day, and today it has room for two more. So the hourly sending sends two copies of this email, and the rest wait for tomorrow.",
  );
  await importLuma(request, BASE);
  await importCivicrm(request, BASE);
  connectGmail(flowDatabase, HELLO);
  // The day's sends so far, all but two of its limit: rows, as no flow sends thousands in its time.
  runSql(
    flowDatabase,
    `WITH sent AS (INSERT INTO sends (purpose, address, outcome, message_id, provider, went_as)
       SELECT 'broadcast', 'earlier-' || i || '@example.com', 'sent', 'earlier-' || i, 'gmail', 'email'
       FROM generate_series(1, ${GMAIL_DAILY_LIMIT - 2}) i RETURNING id, provider)
     INSERT INTO email_sends (send_id, provider, sender) SELECT id, provider, '${HELLO}' FROM sent`,
  );
  const id = addDue(flowDatabase, "Leafleting on Sunday", staffEmail());
  await runSending(request);
  await logIn(page, flowDatabase);
  await page.goto(`${BASE}${staffHref.broadcast(id!)}`);
  await expect(page.getByText(PROVIDERS.gmail.words.atDailyLimit!)).toBeVisible();
  await frame(page, "Two sent, the rest tomorrow");
  story(
    "A week after its time it still hasn't all gone, so it stops, and whoever scheduled it is told how many it didn't reach.",
  );
  runSql(flowDatabase, `UPDATE mailings SET due_at = due_at - interval '${SENDING_DAYS} days' WHERE id = ${id}`);
  await runSending(request);
  const told = newestEmail(
    (one) => one.Subject === broadcastsCopy.notifications.broadcastGaveUp.title["limit"]("Leafleting on Sunday"),
  )!;
  await emailFrame(page, told, "The email saying it stopped");
  await page.goto(`${BASE}${staffHref.broadcast(id!)}`);
  await expect(page.getByText(copy.gaveUp.limit)).toBeVisible();
  await frame(page, "Stopped");
  story("Resume sending sets it going again, to the one it didn't reach, with its days again to go in.");
  await page.getByRole("button", { name: mailingsCopy.mailingPages.resume }).click();
  await expect(page.getByText(copy.gaveUp.limit)).toHaveCount(0);
  await expect(page.getByRole("button", { name: mailingCopy.stopSending })).toBeVisible();
  await frame(page, "Sending again");
});

test("An email whose Gmail isn't connected", async ({ page, request, flowDatabase }) => {
  story(
    "An email is due to go by hello@'s Gmail, but nobody has connected that Gmail. Nothing is sent, and the email waits, its page saying why.",
  );
  await importLuma(request, BASE);
  await importCivicrm(request, BASE);
  const id = addDue(flowDatabase, "Picnic on Sunday", staffEmail());
  await runSending(request);
  await logIn(page, flowDatabase);
  await page.goto(`${BASE}${staffHref.broadcast(id!)}`);
  await expect(page.getByText(PROVIDERS.gmail.words.unready(HELLO))).toBeVisible();
  await frame(page, "Waiting for hello@'s Gmail");
  story("In the list of broadcasts, it's under Sending, waiting for Gmail.");
  await page.goto(`${BASE}${staffHref.broadcasts}`);
  await expect(
    page.getByRole("listitem").filter({ hasText: "Picnic on Sunday" }).getByText(copy.paused.forProvider("Gmail")),
  ).toBeVisible();
  await frame(page, "Waiting for Gmail, in the list");
});

test("An email by Postmark that runs out of time", async ({ page, request, flowDatabase }) => {
  story(
    "An email was due to go by Postmark a week ago, but never started. Its time to send has run out, so it stops, and whoever scheduled it is told why, in Postmark's words.",
  );
  await importLuma(request, BASE);
  const id = addDue(flowDatabase, "Quiz night", staffEmail());
  runSql(
    flowDatabase,
    `UPDATE mailings SET provider = 'postmark', due_at = now() - interval '${SENDING_DAYS} days' - interval '1 hour'
     WHERE id = ${id}`,
  );
  await runSending(request);
  const told = newestEmail(
    (one) => one.Subject === broadcastsCopy.notifications.broadcastGaveUp.title["limit"]("Quiz night"),
  )!;
  expect(told.TextBody).toContain(PROVIDERS.postmark.words.stopped);
  await emailFrame(page, told, "The email saying it stopped");
});

test("A broadcast waiting for CiviCRM", async ({ page, request, flowDatabase }) => {
  story(
    "No import from CiviCRM has finished in the last day, so nobody can be checked against PauseAI Global's records, and nothing goes unchecked. The email waits, and whoever scheduled it is told, once.",
  );
  await importLuma(request, BASE);
  const id = addDue(flowDatabase, "Social on Friday", staffEmail());
  await runSending(request);
  const told = newestEmail(
    (one) => one.Subject === broadcastsCopy.notifications.broadcastWaiting.title("Social on Friday"),
  )!;
  await emailFrame(page, told, "The email saying it waits");
  story("Its page says why it waits, and the day it will give up if it still can't go.");
  await logIn(page, flowDatabase);
  await page.goto(`${BASE}${staffHref.broadcast(id!)}`);
  await expect(page.getByText(/^Waiting for an import from CiviCRM/)).toBeVisible();
  await frame(page, "Waiting for CiviCRM");
});

test("Postmark says nothing of an email's copies", async ({ page, request, flowDatabase }) => {
  story(
    "An email is going out by Postmark. Postmark said it was delivered to one person, soft-bounced another and is trying it again, and took four more twenty minutes ago and has said nothing of them since. It usually says within seconds, but it can hold emails for hours.",
  );
  const title = "March on Saturday";
  await peopleOnLuma(request, flowDatabase, 7);
  const id = addDue(flowDatabase, title, staffEmail());
  // As sending leaves it, started at 11:30: one delivered, one soft-bounced, four Postmark took at 11:40 and said no
  // more of, one to go.
  runSql(
    flowDatabase,
    `UPDATE mailings SET provider = 'postmark', state = 'sending', due_at = '2026-10-16T11:30:00Z',
       updated_at = '2026-10-16T11:30:00Z' WHERE id = ${id};
     WITH people AS (SELECT k.supporter_id AS id, split_part(split_part(p.email, '@', 1), 'person', 2)::int AS n
       FROM luma_people p JOIN supporter_links k ON k.luma_user_id = p.user_id WHERE p.email LIKE 'person%@example.com'),
     c AS (
       INSERT INTO broadcast_messages (mailing_id, supporter_id, address, status, merge_values, sent_at)
       SELECT ${id}, p.id, 'person' || p.n || '@example.com',
         CASE WHEN p.n = 1 THEN 'delivered' WHEN p.n = 7 THEN 'scheduled' ELSE 'sent' END,
         json_build_object('name', 'Person ' || p.n, 'place', 'Leeds', 'values', json_build_object('firstName', 'Person'), 'meets', '[]'::json),
         CASE WHEN p.n < 7 THEN '2026-10-16T11:40:00Z'::timestamptz END
       FROM people p WHERE p.n <= 7 RETURNING id, status, address, sent_at),
     s AS (
       INSERT INTO sends (at, purpose, provider, went_as, address, outcome, message_id, broadcast_message_id)
       SELECT sent_at, 'broadcast', 'postmark', 'email', address, 'sent', 'pm-silent-' || split_part(split_part(address, '@', 1), 'person', 2), id
       FROM c WHERE sent_at IS NOT NULL RETURNING id, provider, broadcast_message_id),
     e AS (INSERT INTO email_sends (send_id, provider) SELECT id, provider FROM s)
     INSERT INTO send_events (send_id, kind, at, details)
     SELECT s.id, CASE WHEN c.status = 'delivered' THEN 'delivered' ELSE 'soft-bounced' END, '2026-10-16T11:40:02Z',
       CASE WHEN c.status = 'delivered' THEN '{}'::jsonb ELSE '{"reason": "Mailbox full"}'::jsonb END
     FROM s JOIN c ON c.id = s.broadcast_message_id WHERE c.status = 'delivered' OR c.address = 'person2@example.com'`,
  );
  await logIn(page, flowDatabase);
  await page.goto(`${BASE}${staffHref.broadcast(id!)}`);
  await expect(page.getByRole("heading", { name: copy.recipientsTitle })).toBeVisible();
  await frame(page, "The email's page, five delayed");
  story("The delayed count lists those Postmark is still trying, and those it has said nothing of, each saying which.");
  await page.getByRole("link", { name: `5 ${stateWords.counts.held}` }).click();
  await expect(page.getByRole("heading", { name: stateWords.tabs.held })).toBeVisible();
  await frame(page, "Those delayed");
  story(
    "The hourly sending takes the last one, whose consent has ended, so it isn't sent. With nothing left to go, the email has all been sent, but it isn't done: it waits on the five delayed. Postmark's tries can't be stopped, so in place of Stop sending there's Give up.",
  );
  await runSending(request);
  await page.goto(`${BASE}${staffHref.broadcast(id!)}`);
  await expect(page.getByText(copy.paused.bar(2, 7))).toBeVisible();
  await expect(page.getByRole("button", { name: mailingCopy.stopSending })).toHaveCount(0);
  await expect(page.getByRole("button", { name: copy.giveUp })).toBeVisible();
  await frame(page, "Waiting on five delayed");
  story("In the list of broadcasts, it's under Sending, waiting.");
  await page.goto(`${BASE}${staffHref.broadcasts}`);
  await expect(page.getByRole("listitem").filter({ hasText: title }).getByText(copy.paused.forDelayed)).toBeVisible();
  await frame(page, "Waiting, in the list");
  story(
    "Seven days after it was due, those still delayed never will arrive, so each is an error, saying what delayed it, and the email is sent.",
  );
  runSql(flowDatabase, `UPDATE mailings SET due_at = due_at - interval '7 days' WHERE id = ${id}`);
  await page.goto(`${BASE}${staffHref.broadcast(id)}?tab=error`);
  await expect(page.getByRole("heading", { name: stateWords.tabs.error })).toBeVisible();
  await frame(page, "Sent, errors once its days ran out");
});

test("Giving up on delayed emails", async ({ page, request, flowDatabase }) => {
  story(
    "An email went by Postmark yesterday. All of it has gone, but Postmark is still trying two of its copies, and staff would rather not wait the rest of the week to hear.",
  );
  const title = "March on Saturday";
  await peopleOnLuma(request, flowDatabase, 3);
  const id = addDue(flowDatabase, title, staffEmail());
  runSql(
    flowDatabase,
    `UPDATE mailings SET provider = 'postmark', state = 'sent', due_at = '2026-10-15T14:30:00Z',
       updated_at = '2026-10-15T14:30:00Z' WHERE id = ${id};
     WITH people AS (SELECT k.supporter_id AS id, split_part(split_part(p.email, '@', 1), 'person', 2)::int AS n
       FROM luma_people p JOIN supporter_links k ON k.luma_user_id = p.user_id WHERE p.email LIKE 'person%@example.com'),
     c AS (
       INSERT INTO broadcast_messages (mailing_id, supporter_id, address, status, merge_values, sent_at)
       SELECT ${id}, p.id, 'person' || p.n || '@example.com', CASE WHEN p.n = 1 THEN 'delivered' ELSE 'sent' END,
         json_build_object('name', 'Person ' || p.n, 'place', 'Leeds', 'values', json_build_object('firstName', 'Person'), 'meets', '[]'::json),
         '2026-10-15T14:40:00Z'
       FROM people p RETURNING id, status, address, sent_at),
     s AS (
       INSERT INTO sends (at, purpose, provider, went_as, address, outcome, message_id, broadcast_message_id)
       SELECT sent_at, 'broadcast', 'postmark', 'email', address, 'sent', 'pm-give-up-' || split_part(split_part(address, '@', 1), 'person', 2), id
       FROM c RETURNING id, provider, broadcast_message_id),
     e AS (INSERT INTO email_sends (send_id, provider) SELECT id, provider FROM s)
     INSERT INTO send_events (send_id, kind, at, details)
     SELECT s.id, CASE WHEN c.status = 'delivered' THEN 'delivered' ELSE 'soft-bounced' END, '2026-10-15T14:40:02Z',
       CASE WHEN c.status = 'delivered' THEN '{}'::jsonb ELSE '{"reason": "Mailbox full"}'::jsonb END
     FROM s JOIN c ON c.id = s.broadcast_message_id`,
  );
  await logIn(page, flowDatabase);
  await page.goto(`${BASE}${staffHref.broadcast(id!)}`);
  await expect(page.getByRole("button", { name: copy.giveUp })).toBeVisible();
  await frame(page, "Waiting on two delayed, with Give up");
  story(
    "Give up stops waiting: the email is stopped, and the two delayed count as errors, as they would once its days ran out.",
  );
  await page.getByRole("button", { name: copy.giveUp }).click();
  await expect(page.getByText(mailingCopy.states.cancelled, { exact: true })).toBeVisible();
  await frame(page, "Stopped, two errors");
  story("In the list of broadcasts, it stays under Just finished for a day after it went, stopped.");
  await page.goto(`${BASE}${staffHref.broadcasts}`);
  await expect(page.getByRole("region", { name: mailingCopy.justFinished }).getByText(title)).toBeVisible();
  await frame(page, "Stopped, under Just finished");
});

test("A reply that asks us to stop", async ({ page, request, flowDatabase }) => {
  story(
    "A supporter replied to an email. The reply came to hello@'s inbox, which the site reads, so it's on the email's page, counted in amber until someone looks at it.",
  );
  await importLuma(request, BASE);
  const sent = await sentBroadcast(request, flowDatabase, "email", "Thank you for marching");
  runSql(flowDatabase, `UPDATE broadcast_messages SET topics = '{events}' WHERE mailing_id = ${sent.id}`);
  await replyToCopy(request, flowDatabase, sent.copy, "broadcast-reply-stop.eml");
  await logIn(page, flowDatabase);
  await page.goto(`${BASE}${staffHref.broadcast(sent.id)}`);
  await expect(page.getByText(stateWords.tags.look!)).toBeVisible();
  await frame(page, "A reply to look at");
  story(
    "The thread shows the reply under our email. It asks to stop, so they record it as an opt-out of all bulk email.",
  );
  await page.goto(`${BASE}${staffHref.broadcastCopy(sent.id, sent.copy)}`);
  await expect(page.getByText(/could you please stop sending me these/)).toBeVisible();
  await inView(page.getByRole("button", { name: copy.replies.reply }));
  await frame(page, "The reply, with its buttons", { window: true });
  story("Unsubscribe them opens the form a supporter's page has, but needn't ask how they told us: by replying.");
  const words = supportersCopy.supporters.detail.permissions.recordOptOut;
  await page.getByRole("button", { name: words.open }).click();
  await page.getByRole("button", { name: `${words.what}: ${words.choose}` }).click();
  await page.getByRole("button", { name: copy.replies.bulk }).click();
  await frame(page, "Unsubscribe them, all bulk email chosen", { window: true });
  await page.getByRole("button", { name: words.record }).click();
  await expect(page.getByText(/Recorded as an opt-out/).first()).toBeVisible();
  await frame(page, "Recorded as an opt-out");
});

test("Answering a reply", async ({ page, request, flowDatabase }) => {
  story(
    "A supporter replied to an email to say thanks. Staff answer it on the email's page, rather than in hello@'s Gmail, at the foot of the thread.",
  );
  await importLuma(request, BASE);
  const sent = await sentBroadcast(request, flowDatabase, "email", "Thank you for marching");
  await replyToCopy(request, flowDatabase, sent.copy, "broadcast-reply-thanks.eml");
  await logIn(page, flowDatabase);
  await page.goto(`${BASE}${staffHref.broadcastCopy(sent.id, sent.copy)}`);
  await expect(page.getByText(/See you at the next one/)).toBeVisible();
  await page.getByRole("button", { name: copy.replies.reply }).click();
  const editor = page.getByRole("textbox", { name: copy.replies.answerLabel });
  await expect(editor).toBeFocused();
  await editor.pressSequentially("Thank you for coming! The next march is on 6 December.");
  await inView(page.getByRole("button", { name: copy.replies.discard }));
  await frame(page, "Writing a reply", { window: true });
  story(
    "Send reply sends it by Gmail from hello@, in the same conversation as their reply. It's in the thread, the reply is settled, and the History says who answered. Under our answer, the last message, Follow up writes another.",
  );
  await page.getByRole("button", { name: copy.replies.send }).click();
  await expect(page.getByText(copy.replies.sentBy(staffEmail()))).toBeVisible();
  await expect(page.getByRole("button", { name: copy.replies.nothing })).toHaveCount(0);
  await expect(page.getByRole("button", { name: copy.replies.followUp })).toBeVisible();
  await frame(page, "The reply, answered");
  story("The email they get, from hello@, as an answer to theirs.");
  // To them by name, as they're a supporter, at the address their copy went to.
  const [address] = runSql(flowDatabase, `SELECT address FROM broadcast_messages WHERE id = ${sent.copy}`);
  const answer = () =>
    newestEmail((one) => one.To.endsWith(`<${address}>`) && one.Subject === "Re: Thank you for marching");
  await expect.poll(answer).toBeTruthy();
  await emailFrame(page, answer()!, "The answer they get");
});

test("An answer written in Gmail", async ({ page, request, flowDatabase }) => {
  story(
    "A supporter replied to an email, and a staff member answered it in hello@'s Gmail rather than here. Reading hello@'s mailbox finds the answer in the reply's conversation, keeps it in the thread, and settles the reply.",
  );
  await importLuma(request, BASE);
  const sent = await sentBroadcast(request, flowDatabase, "email", "Thank you for marching");
  await replyToCopy(request, flowDatabase, sent.copy, "broadcast-reply-thanks.eml");
  // hello@'s answer, written in its Gmail, in the conversation: it names our copy and their reply.
  const [copyId, address] = runSql(
    flowDatabase,
    `SELECT rfc_message_id, address FROM broadcast_messages WHERE id = ${sent.copy}`,
  )[0].split("\t");
  const answer = [
    `From: PauseAI UK <${HELLO}>`,
    `To: ${address}`,
    "Subject: Re: Thank you for marching",
    `Date: ${new Date(FIXTURE_NOW).toUTCString()}`,
    "Message-ID: <flow-gmail-answer@mail.gmail.com>",
    "In-Reply-To: <fixture-broadcast-reply-thanks@example.com>",
    `References: <${copyId}> <fixture-broadcast-reply-thanks@example.com>`,
    "Content-Type: text/plain; charset=utf-8",
    "",
    "Thank you! The next march is on 6 December.",
  ].join("\r\n");
  deliverToGmail(HELLO, answer, { scope: flowDatabase, dir: LETTERS_INBOX_DIR });
  await readInbox(request);
  await logIn(page, flowDatabase);
  await page.goto(`${BASE}${staffHref.broadcastCopy(sent.id, sent.copy)}`);
  await expect(page.getByText(copy.replies.sentInGmail(HELLO))).toBeVisible();
  await frame(page, "The answer from Gmail, in the thread");
});

test("Replies waiting on two broadcasts", async ({ page, request, flowDatabase }) => {
  story(
    "Replies to two broadcasts wait for staff: two from one person to an email, one to a text. The next sending run counts the people, as each broadcast's Replies to check tab does. Jo made both and watches them, not this staff member, so on Broadcasts their strips fold into one grey strip saying they're Jo's, and the sidebar counts both people beside Broadcasts in grey.",
  );
  await importLuma(request, BASE);
  const email = await sentBroadcast(request, flowDatabase, "email", "Thank you for marching");
  const text = await sentBroadcast(request, flowDatabase, "text", "March day: where to meet");
  await replyToCopy(request, flowDatabase, email.copy, "broadcast-reply-thanks.eml");
  await replyToCopy(request, flowDatabase, email.copy, "broadcast-reply-stop.eml");
  // The text's reply, as WhatsApp's webhook brings it, answering the copy that reached them.
  const [number, wamid] = runSql(
    flowDatabase,
    `SELECT substr(c.address, 2) || '|' || (SELECT s.message_id FROM sends s WHERE s.broadcast_message_id = c.id AND s.outcome = 'sent' ORDER BY s.at DESC LIMIT 1) FROM broadcast_messages c WHERE c.id = ${text.copy}`,
  )[0].split("|");
  await postWhatsAppWebhook(
    request,
    BASE,
    messageFrom(number, "wamid.flow-wait", wamid, { text: "Where do we meet?" }),
  );
  await runSending(request);
  await logIn(page, flowDatabase);
  await page.goto(`${BASE}${staffHref.broadcasts}`);
  const strips = notificationsCopy.strips;
  await expect(page.getByText(strips.others.summary(false, ["jo@pauseai.uk"]))).toBeVisible();
  await expect(
    page.getByRole("img", { name: shellCopy.nav.waiting.others(2), includeHidden: true }).first(),
  ).toBeAttached();
  await frame(page, "Broadcasts, Jo's replies folded");
  story("Show opens them, a strip each, for whoever covers for Jo.");
  await page.getByText(strips.others.show).click();
  await expect(page.getByRole("list", { name: strips.others.label }).getByRole("listitem")).toHaveCount(2);
  await frame(page, "Broadcasts, Jo's replies shown");
  story("The text's page, at its copies to look at, has the one reply waiting.");
  await page.goto(`${BASE}${staffHref.broadcast(text.id)}?tab=look`);
  await frame(page, "The text's replies to look at");
});

test("What the lists mean, and a change waiting on the site", async ({ page, request, flowDatabase }) => {
  story("Beside the lists, a ? says what each means and who's on it.");
  await importLuma(request, BASE);
  await logIn(page, flowDatabase);
  await startFromList(page, EMAIL, EMAILABLE);
  const lists = page.getByRole("group", { name: copy.facts.list });
  const bubble = await openBubble(
    lists.getByRole("button", {
      name: supportersCopy.supporters.detail.permissions.listHelp(supportersCopy.supporters.filters.lists.updates),
    }),
  );
  await expect(bubble.getByText(supportersCopy.supporters.detail.permissions.details.updates.about)).toBeVisible();
  await frame(page, "What the lists mean");
  await page.keyboard.press("Escape");
  story(
    "A list pressed is chosen at once, while the site works out again who the broadcast goes to. Till it has, Calculating shows where Saved does, the count is faint, as it's the last list's, and Schedule waits.",
  );
  // The site's answer held back, so the wait stays to be seen.
  const actions = await holdActions(page);
  const volunteering = lists.getByRole("radio", {
    name: supportersCopy.supporters.filters.lists.volunteering,
    exact: true,
  });
  const calculating = page.getByText(mailingCopy.savePill.calculating);
  await volunteering.click();
  await expect(volunteering).toBeChecked();
  await expect(calculating).toBeVisible();
  await frame(page, "Volunteering chosen at once, who it goes to still being worked out");
  story("The site's answer brings the count for Volunteering.");
  await actions.release();
  await expect(calculating).toHaveCount(0);
  await expect(volunteering).toBeChecked();
  await frame(page, "The count for Volunteering");
  story(
    "A list by the other way does the same. With nothing written yet, Text shows a text's form, greyed. A list pressed there is chosen at once, and the form stays greyed till the site has made the draft a text.",
  );
  await page
    .getByRole("radiogroup", { name: copy.consentChannel })
    .getByRole("radio", { name: copy.channels.text })
    .click();
  await expect(page.getByText(copy.problems["no-consent"])).toBeVisible();
  const held = await holdActions(page);
  const byText = lists.getByRole("radio", { name: supportersCopy.supporters.filters.lists.updates, exact: true });
  await byText.click();
  await expect(byText).toBeChecked();
  await expect(calculating).toBeVisible();
  await frame(page, "Updates by text chosen at once, the text's form greyed till the draft is one");
  await held.release();
  await expect(calculating).toHaveCount(0);
  await expect(page.getByText(copy.problems["no-consent"])).toHaveCount(0);
  await expect(byText).toBeChecked();
  await frame(page, "The draft, now a text to Updates");
});

/** What the page says at its top: an alert, as Next's own announcer of the page's title is, so found by its words. */
const saidAtTop = (page: Page, words: string) => page.getByRole("alert").filter({ hasText: words });

test("A draft a colleague schedules meanwhile", async ({ page, request, flowDatabase }) => {
  story("Staff have a draft email open. A colleague, with the same draft open elsewhere, schedules it.");
  await importLuma(request, BASE);
  await logIn(page, flowDatabase);
  await startFromList(page, EMAIL, EMAILABLE);
  const id = new URL(page.url()).pathname.split("/").at(-1);
  await savedAfter(page, () => page.getByLabel(copy.subject).fill("Events near you this month"));
  await frame(page, "The draft, open");
  runSql(
    flowDatabase,
    `UPDATE mailings SET state = 'scheduled', due_at = now() + interval '2 days', version = version + 1 WHERE id = ${id}`,
  );
  story(
    "They choose another list for it. It's no longer a draft, so its list can't change: the page says so at its top, and shows the email as it stands, scheduled.",
  );
  await page
    .getByRole("group", { name: copy.facts.list })
    .getByRole("radio", { name: supportersCopy.supporters.filters.lists.volunteering, exact: true })
    .click();
  await expect(saidAtTop(page, copy.refusals.draft.gone)).toBeVisible();
  await expect(page.getByRole("button", { name: mailingCopy.unschedule })).toBeVisible();
  await frame(page, "Scheduled by a colleague, said at the top");
  story(
    "The colleague unschedules it again. Unschedule, pressed here, finds nothing to stop: the page says so, and shows the draft.",
  );
  runSql(flowDatabase, `UPDATE mailings SET state = 'draft', version = version + 1 WHERE id = ${id}`);
  await page.getByRole("button", { name: mailingCopy.unschedule }).click();
  await expect(saidAtTop(page, copy.refusals.stop.gone)).toBeVisible();
  await expect(page.getByLabel(copy.subject)).toHaveValue("Events near you this month");
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await frame(page, "Unscheduled already, said at the top");
});

test("A draft a colleague changes, then deletes", async ({ page, request, flowDatabase }) => {
  story(
    "Staff write an email and give it a time. A colleague, with the same draft open elsewhere, changes its subject.",
  );
  await importLuma(request, BASE);
  await logIn(page, flowDatabase);
  await startFromList(page, EMAIL, EMAILABLE);
  const id = new URL(page.url()).pathname.split("/").at(-1);
  await page.getByLabel(copy.subject).fill("Events near you this month");
  const words = page.getByRole("textbox", { name: copy.emailLabel });
  // On the empty line under the greeting, above the signature.
  await caretInEmpty(words, 1);
  await savedAfter(page, () => page.keyboard.type("See you at the march."));
  await savedAfter(page, () => page.getByLabel(mailingCopy.hour, { exact: false }).selectOption("14"));
  runSql(flowDatabase, `UPDATE mailings SET subject = 'Events this month', version = version + 1 WHERE id = ${id}`);
  story(
    "Schedule would send what's on this page, not what the colleague saved, so it doesn't. The draft says it changed somewhere else, as it does when a save finds that.",
  );
  const send = page.getByRole("region", { name: copy.sections.send });
  await send.getByRole("button", { name: copy.schedule(EMAILABLE, "email") }).click();
  await expect(page.getByText(mailingCopy.saveStates.conflict)).toBeVisible();
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await frame(page, "Changed elsewhere, so not scheduled");
  story(
    "Then the colleague deletes the draft. Schedule, pressed again, finds it gone. The page says so at its top, above what staff see for a draft that isn't there.",
  );
  runSql(flowDatabase, `DELETE FROM mailings WHERE id = ${id}`);
  await send.getByRole("button", { name: copy.schedule(EMAILABLE, "email") }).click();
  await expect(saidAtTop(page, copy.refusals.draft.gone)).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: shellCopy.notFound.title })).toBeVisible();
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await frame(page, "Deleted by a colleague, said at the top");
});

test("WhatsApp approves a template as it's withdrawn", async ({ page, request, flowDatabase }) => {
  story(
    "Staff sent a text's new words to WhatsApp for approval, and now want to change them. While the draft is open, WhatsApp approves them.",
  );
  await importLuma(request, BASE);
  await logIn(page, flowDatabase);
  await startFromList(page, TEXT, TEXTABLE);
  await chooseTemplate(page, copy.newTemplate);
  await page.getByRole("textbox", { name: copy.templateWords }).click();
  await page.keyboard.type("Doors open at 09:30 for PauseCon.");
  await savedAfter(page, () => page.getByLabel(copy.templateName).fill("PauseCon doors"));
  await savedAfter(page, () => page.getByLabel(mailingCopy.hour, { exact: false }).selectOption("14"));
  await page.getByRole("button", { name: copy.submitTemplate }).click();
  await expect(page.getByRole("button", { name: copy.withdrawTemplate })).toBeVisible();
  const [name] = runSql(flowDatabase, "SELECT meta_name FROM whatsapp_template_variants WHERE status = 'pending'");
  await postWhatsAppWebhook(request, BASE, templateStatus(name!, "APPROVED"));
  story(
    "Withdraw approval request, pressed twice, finds nothing waiting to take back. The page says so at its top, and no longer offers to withdraw.",
  );
  await page.getByRole("button", { name: copy.withdrawTemplate }).click();
  await page.getByRole("button", { name: copy.withdrawSure }).click();
  await expect(saidAtTop(page, copy.refusals.withdraw.gone)).toBeVisible();
  await expect(page.getByRole("button", { name: copy.withdrawTemplate })).toHaveCount(0);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await frame(page, "Approved meanwhile, said at the top");
});

test("A broadcast's times, changed too late", async ({ page, request, flowDatabase }) => {
  story(
    "An email began going out 13 hours ago, and hasn't all gone, as hello@'s Gmail has room for only two more today. Staff open Change the times, to have it stop trying sooner than in seven days.",
  );
  await importLuma(request, BASE);
  await importCivicrm(request, BASE);
  connectGmail(flowDatabase, HELLO);
  // The day's sends so far, all but two of its limit: rows, as no flow sends thousands in its time.
  runSql(
    flowDatabase,
    `WITH sent AS (INSERT INTO sends (purpose, address, outcome, message_id, provider, went_as)
       SELECT 'broadcast', 'earlier-' || i || '@example.com', 'sent', 'earlier-' || i, 'gmail', 'email'
       FROM generate_series(1, ${GMAIL_DAILY_LIMIT - 2}) i RETURNING id, provider)
     INSERT INTO email_sends (send_id, provider, sender) SELECT id, provider, '${HELLO}' FROM sent`,
  );
  const id = addDue(flowDatabase, "Stall on Saturday", staffEmail());
  await runSending(request);
  runSql(flowDatabase, `UPDATE mailings SET due_at = now() - interval '13 hours' WHERE id = ${id}`);
  await logIn(page, flowDatabase);
  await page.goto(`${BASE}${staffHref.broadcast(id!)}`);
  const times = await openBubble(page.getByRole("button", { name: copy.changeTimes }));
  const length = times.getByRole("combobox", { name: copy.keepsTryingFor });
  await length.selectOption({ label: copy.finishChoice(720) });
  await frame(page, "12 hours chosen, which ended an hour ago", { window: true });
  story("Change them can't: the form says the times have passed, under the choice, which stays as it was left.");
  await times.getByRole("button", { name: copy.saveTimes }).click();
  await expect(times.getByText(copy.refusals.reschedule["too-soon"])).toBeVisible();
  await expect(length).toHaveValue("720");
  await frame(page, "Times that have passed, said under them", { window: true });
  story(
    "They choose a day instead. By then a colleague has stopped the email, so its times can't change: the page says so at its top, and shows it stopped.",
  );
  await length.selectOption({ label: copy.finishChoice(24 * 60) });
  runSql(flowDatabase, `UPDATE mailings SET state = 'cancelled' WHERE id = ${id}`);
  await times.getByRole("button", { name: copy.saveTimes }).click();
  await expect(saidAtTop(page, copy.refusals.reschedule.gone)).toBeVisible();
  await expect(page.getByText(mailingCopy.states.cancelled, { exact: true })).toBeVisible();
  await frame(page, "Stopped by a colleague, said at the top");
});

test("A stopped broadcast a colleague resumes, then deletes", async ({ page, request, flowDatabase }) => {
  story(
    "An email stopped as it hadn't all gone in time, and its page offers to resume it. A colleague, with the same page open elsewhere, resumes it first.",
  );
  await importLuma(request, BASE);
  const id = addDue(flowDatabase, "Social on Friday", staffEmail());
  runSql(
    flowDatabase,
    `UPDATE mailings SET state = 'cancelled', gave_up = true, waiting_since = now() - interval '1 day', wait_reason = 'limit'
     WHERE id = ${id}`,
  );
  await logIn(page, flowDatabase);
  await page.goto(`${BASE}${staffHref.broadcast(id!)}`);
  await expect(page.getByText(copy.gaveUp.limit)).toBeVisible();
  await frame(page, "Stopped, with Resume sending");
  runSql(
    flowDatabase,
    `UPDATE mailings SET state = 'scheduled', gave_up = false, waiting_since = NULL, wait_reason = NULL,
       due_at = now() + interval '1 day' WHERE id = ${id}`,
  );
  story("Resume sending, pressed here, finds nothing to resume. The page says so at its top, and shows it scheduled.");
  await page.getByRole("button", { name: mailingCopy.resume }).click();
  await expect(saidAtTop(page, copy.refusals.resume.gone)).toBeVisible();
  await expect(page.getByRole("button", { name: mailingCopy.unschedule })).toBeVisible();
  await frame(page, "Resumed by a colleague, said at the top");
  story("Then the colleague deletes it. Copy broadcast, pressed here, finds nothing to copy, and the page says so.");
  runSql(flowDatabase, `DELETE FROM mailings WHERE id = ${id}`);
  await page.getByRole("button", { name: copy.copyBroadcast }).click();
  await expect(saidAtTop(page, copy.refusals.copy.gone)).toBeVisible();
  await frame(page, "Deleted by a colleague, said at the top");
});

test("A reply a colleague deals with first", async ({ page, request, flowDatabase }) => {
  story(
    "A supporter replied to an email, and staff open its thread. Before they decide what to do with it, a colleague records that there's nothing to do.",
  );
  await importLuma(request, BASE);
  const sent = await sentBroadcast(request, flowDatabase, "email", "Thank you for marching");
  await replyToCopy(request, flowDatabase, sent.copy, "broadcast-reply-thanks.eml");
  await logIn(page, flowDatabase);
  await page.goto(`${BASE}${staffHref.broadcastCopy(sent.id, sent.copy)}`);
  await expect(page.getByText(/See you at the next one/)).toBeVisible();
  await inView(page.getByRole("button", { name: copy.replies.nothing }));
  await frame(page, "The reply, waiting", { window: true });
  runSql(
    flowDatabase,
    `UPDATE broadcast_replies SET outcome = 'nothing', dealt_by = 'jo@pauseai.uk', dealt_at = now()
     WHERE message_id = ${sent.copy}`,
  );
  story(
    "Nothing to do, pressed here, has nothing left to record. The page says so at its top, and shows who dealt with the reply.",
  );
  await page.getByRole("button", { name: copy.replies.nothing }).click();
  await expect(saidAtTop(page, copy.refusals.deal.gone)).toBeVisible();
  await expect(page.getByRole("button", { name: copy.replies.nothing })).toHaveCount(0);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await frame(page, "Dealt with already, said at the top");
});
