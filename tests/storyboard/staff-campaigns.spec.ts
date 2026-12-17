import { TEST_MPS } from "@/lib/politicians/test-mps";
import { campaigns, copy as emailYourMpCopy } from "@/lib/content/pauseai-uk/email-your-mp";
import { exampleCampaigns } from "@/app/(sites)/pauseai-uk/(site)/campaigns/_components/campaigns.examples";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import { runSql } from "@/scripts/fresh-database.mjs";
import { BILL_THANKS, openLookup, sentLetterId, SUBJECTS } from "./letter-steps";
import { caretInEmpty } from "./editor-steps";
import { addFilter } from "./list-steps";
import { deliver, readInbox, runQueue, testProxy } from "./letters-inbox-steps";
import { fixtureReply } from "./gmail-steps";
import {
  addStaffAccount,
  EVERYTHING,
  expectClosed,
  logIn,
  opensClosedPages,
  staffEmail,
  WITH_SUPPORTERS,
} from "./login-steps";
import { newestEmail } from "./outbox-steps";
import { chooseDay } from "./date-steps";
import { ADMIN, sentTo } from "./staff-inboxes";
import { emailFrame } from "./email-frame";
import { inView, openBubble, openGroup, press } from "./settle";
import { addPauseaiEmails, importPoliticians, recordAnswers } from "./politician-steps";
import { BASE, expect, frame, madeUpAddress, story, test } from "./fixtures";
import type { Section } from "./report/frames";
import { addRowTo } from "./rows";
import { asksCopy } from "@/lib/asks/copy";
import { mailingsCopy } from "@/app/(staff)/staff/_components/mailings/copy";
import { lettersCopy } from "@/app/(staff)/staff/_components/letters/copy";
import { oversightCopy } from "@/lib/oversight/copy";
import { campaignsCopy } from "@/app/(staff)/staff/_components/campaigns/copy";
import { politiciansCopy } from "@/app/(staff)/staff/_components/politicians/copy";
import { campaignsCopy as notificationWords } from "@/lib/campaigns/copy";

export const section: Section = { name: "Campaigns, asks and sent emails", part: "Staff pages", order: 80 };

// Campaigns, each ask's page and form, and the sent emails. Each flow on its
// own database.

const copy = campaignsCopy.campaigns;

/** An ask staff made: a letter, with no way to answer it yet. */
const OUR_LETTER = { slug: "our-letter", title: "Our letter", kind: "letter", date: "2026-10-01" };

test("Campaigns", async ({ page, flowDatabase }) => {
  story(
    "Jane writes to her MP. Campaigns lists each one under the month of its most recent letter, with the same counts as a mailing.",
  );
  await sentLetterId(page, flowDatabase, madeUpAddress("Jane Smith", 41));
  await page.goto(`${BASE}/staff/supporters/campaigns/letters`);
  await expect(page).toHaveURL(`${BASE}/staff/supporters/campaigns`);
  await frame(page, "The list of campaigns");

  story(
    "A campaign's page shows the letter people were given, how many changed its wording, and the letters they sent.",
  );
  await page.getByRole("link", { name: exampleCampaigns[0].title, exact: true }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(exampleCampaigns[0].title);
  await expect(page.getByRole("region", { name: copy.theLetter })).toContainText(SUBJECTS[campaigns[0].slug]);
  await frame(page, "A campaign's page");

  story("Each count shows only the letters it counts: the sent count, the letters that went.");
  await page
    .getByRole("link", { name: new RegExp(` ${lettersCopy.copyStates.counts.sent}$`) })
    .first()
    .click();
  await expect(page).toHaveURL(/tab=sent/);
  await expect(page.getByRole("heading", { name: lettersCopy.copyStates.tabs.sent })).toBeVisible();
  await frame(page, "The letters sent");
});

/** Backy McTestface MP, whom Kim writes to. */
const BACKY = TEST_MPS.find((mp) => mp.name === "Backy McTestface MP")!;

/** An MP's reply to `letter`, the fixture message `file`, arriving at its sender's proxy, for the hourly read to relay. */
function mpReplied(database: string, letter: string, file: string) {
  const [tag] = runSql(
    database,
    `SELECT p.tag FROM letters_from_supporters s JOIN proxies p ON p.id = s.proxy_id WHERE s.id = ${letter}`,
  );
  // Sent as a plain reply, as some offices send their acknowledgements, with nothing marking it automatic.
  const plain = fixtureReply(`${file}.eml`, testProxy(tag))
    .replace(/^Auto-Submitted: .*\n/m, "")
    .replace(/^Subject: Automatic reply: /m, "Subject: Re: ");
  deliver(database, plain);
}

test("MPs' replies to check", async ({ page, request, flowDatabase }) => {
  const title = "Regulate AI developers now";
  story(
    `Jane wrote to Testy McTestface MP in "${title}", and Kim to Backy McTestface MP. Testy sent a template reply; Backy's office sent an acknowledgement. The site relays each to the supporter, and nobody on the staff has dealt with them.`,
  );
  const jane = await sentLetterId(page, flowDatabase, madeUpAddress("Jane Smith", 41));
  const kim = await sentLetterId(page, flowDatabase, madeUpAddress("Kim Seed", 41), BACKY, "Kim Seed");
  // Jo watches the campaign.
  addStaffAccount(flowDatabase, "jo@pauseai.uk", WITH_SUPPORTERS);
  addRowTo(flowDatabase, "watchers", {
    campaign_slug: "regulate-letter-pm",
    email: "jo@pauseai.uk",
    why: "pressed watch",
  });
  mpReplied(flowDatabase, jane, "mp-template");
  mpReplied(flowDatabase, kim, "office-acknowledgement");
  await readInbox(request);

  story(
    "The site counts the replies waiting each time it reads Gmail or sends, and the first time, the admin, on All for campaigns, and Jo, who watches the campaign, get an email.",
  );
  await runQueue(request);
  const words = notificationWords.replyNotification;
  const alert = newestEmail((email) => email.Subject === `${words.title(title)} (2)`)!;
  expect(sentTo(alert, ADMIN)).toBe(true);
  expect(sentTo(alert, "jo@pauseai.uk")).toBe(true);
  expect(alert.TextBody).toContain("/staff/supporters/campaigns/regulate-letter-pm?tab=look");
  await emailFrame(page, alert, "The email to the admin and the campaign's watcher");

  story(
    "On Campaigns, a strip at the top says replies wait, and the campaign's row counts its letters to check, in blue.",
  );
  await page.goto(`${BASE}/staff/supporters/campaigns`);
  const row = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: title, exact: true }) });
  const toCheck = row.getByRole("link", { name: `2 ${lettersCopy.copyStates.counts.look}` });
  await expect(toCheck).toBeVisible();
  await frame(page, "Campaigns, with replies to check");

  story("The count opens the campaign's letters with a reply to check, as a mailing's does.");
  await toCheck.click();
  await expect(page).toHaveURL(`${BASE}/staff/supporters/campaigns/regulate-letter-pm?tab=look`);
  await expect(page.getByRole("heading", { name: lettersCopy.copyStates.tabs.look })).toBeVisible();
  const letterOf = (mp: string) =>
    page.getByRole("row").filter({ hasText: mp }).getByRole("link", { name: staffVocabulary.theLetter });
  await expect(letterOf("Backy McTestface MP")).toBeVisible();
  await frame(page, "The campaign's letters to check");

  story(
    "Kim's letter's page has Set answer and Nothing to do under Backy's reply. It's only an acknowledgement, which doesn't say so in a way the site can tell, so it waits too.",
  );
  await letterOf("Backy McTestface MP").click();
  const nothing = page.getByRole("button", { name: mailingsCopy.answers.nothing });
  await inView(nothing);
  await frame(page, "Backy's acknowledgement, waiting", { window: true });
  story("Nothing to do deals with it, and says who said so.");
  await nothing.click();
  await expect(page.getByText(mailingsCopy.answers.nothingDone(staffEmail(), ""))).toBeVisible();
  await frame(page, "Nothing to do, said");

  story(
    "Testy's reply, on Jane's letter's page, is a template that doesn't answer the ask. Set answer opens the ask's form under it; they pick Other, with a note, and save.",
  );
  await page.goto(`${BASE}/staff/supporters/campaigns/letters/${jane}`);
  const answers = politiciansCopy.politician;
  const set = page.getByRole("button", { name: answers.setAnswer });
  await inView(set);
  const form = await openBubble(set);
  await form.getByRole("radio", { name: asksCopy.statuses.other }).click();
  await form.getByLabel(answers.note).fill("A template that doesn't answer the ask");
  await frame(page, "Setting Testy's answer", { window: true });
  story("Saved, the reply is dealt with, and the campaign has no letters left to check.");
  await form.getByRole("button", { name: answers.save }).click();
  await expect(page.getByRole("button", { name: answers.setAnswer })).toHaveCount(0);
  await page.goto(`${BASE}/staff/supporters/campaigns/regulate-letter-pm`);
  await expect(page.getByRole("link", { name: new RegExp(` ${lettersCopy.copyStates.counts.look}$`) })).toHaveCount(0);
  await frame(page, "No letters left to check");
});

test("Staff edit a campaign's letter", async ({ page, flowDatabase }) => {
  const bill = campaigns[1];
  const writer = campaignsCopy.campaignLetter;
  story("Staff open the bill's campaign. Its letter is the version the code had, published for them to edit.");
  await logIn(page, flowDatabase, WITH_SUPPORTERS);
  await page.goto(`${BASE}/staff/supporters/campaigns/${bill.slug}`);
  await expect(page.getByRole("region", { name: copy.theLetter })).toContainText(SUBJECTS[bill.slug]);
  await frame(page, "The bill's campaign and its letter");

  story("Edit the letter opens a draft, a copy of it. Beside it is the letter as an MP's constituent starts from it.");
  await page.getByRole("link", { name: copy.editLetter }).click();
  await expect(page).toHaveURL(`${BASE}/staff/supporters/campaigns/${bill.slug}/letter`);
  const preview = page.getByRole("region", { name: writer.preview });
  await expect(preview.getByRole("paragraph").filter({ hasText: writer.exampleSender })).toBeVisible();
  await frame(page, "The draft and its preview, for an MP who signed");

  story(
    "A part of the letter can be only for MPs who stand somewhere on an ask. Only those who…, under the letter, lists the asks, a long name wrapping in the box. Pressing an ask opens the choices the politicians list offers for it, set in under one another: everyone asked, those yet to reply, any reply and each answer, and those never asked.",
  );
  await openBubble(page.getByRole("button", { name: mailingsCopy.mailingEditor.addOnlyFor }));
  const menu = page.getByRole("group", { name: mailingsCopy.mailingEditor.askedTitles.only });
  await expect(menu).toBeVisible();
  await frame(page, "Who a part can be for", { window: true });
  await openGroup(menu.locator("summary").first());
  await expect(menu.locator("details[open]").getByRole("button").first()).toBeVisible();
  await frame(page, "Where an MP can stand on an ask", { window: true });
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();

  story(
    "The preview starts with the first MP, who signed ControlAI's letter, so their letter has the thank-you. The thank-you part's button shows it for an MP who didn't.",
  );
  const part = preview.getByRole("button", { name: /signed ControlAI/ });
  await expect(part).toHaveAttribute("aria-pressed", "true");
  await expect(preview.getByText(BILL_THANKS)).toBeVisible();
  await part.click();
  await expect(part).toHaveAttribute("aria-pressed", "false");
  await expect(preview.getByText(BILL_THANKS)).toBeHidden();
  await frame(page, "The preview for an MP who didn't sign");

  story("She changes the subject. It saves as she types, but supporters don't see it yet.");
  const subject = "Please attend the debate on the Artificial Superintelligence Bill";
  await page.getByLabel(mailingsCopy.mailingPages.subject).fill(subject);
  await expect(page.getByRole("status").first()).toHaveText(mailingsCopy.mailingPages.savePill.saved);
  await frame(page, "The subject changed, saved");

  story("Publish makes it the version supporters start from, and goes back to the campaign.");
  await page.getByRole("button", { name: writer.publish }).click();
  await expect(page).toHaveURL(`${BASE}/staff/supporters/campaigns/${bill.slug}`);
  await expect(page.getByRole("region", { name: copy.theLetter })).toContainText(subject);
  await expect(page.getByRole("link", { name: copy.editLetter })).toBeVisible();
  await frame(page, "The new version on the campaign's page");

  story("A supporter writing to their MP about the bill now starts from it.");
  await openLookup(page, BASE, "ZZ9 9ZZ", `/campaigns/${bill.slug}`);
  await page.getByRole("button", { name: emailYourMpCopy.lookup.button }).click();
  await expect(page).toHaveURL(`${BASE}/campaigns/${bill.slug}/write`);
  await expect(page.getByLabel(emailYourMpCopy.form.subjectLabel)).toHaveValue(subject);
  await frame(page, "The letter a supporter starts from");
});

test("Staff make a campaign", async ({ page, flowDatabase }) => {
  const form = campaignsCopy.campaignForm;
  const writer = campaignsCopy.campaignLetter;
  const title = "Stop the superintelligence race";
  const subject = "Please speak up against the race to superintelligence";
  const path = "/campaigns/stop-superintelligence-race";
  story(
    "New campaign, over the list of campaigns, asks for its title, its identifier and the ask it puts, as a new ask's form does.",
  );
  await logIn(page, flowDatabase, WITH_SUPPORTERS);
  await page.goto(`${BASE}/staff/supporters/campaigns`);
  await page.getByRole("link", { name: form.newTitle }).click();
  await expect(page).toHaveURL(`${BASE}/staff/supporters/campaigns/new`);
  await frame(page, "A new campaign");

  story("It can't be made without a title.");
  await page.getByRole("button", { name: form.save }).click();
  await expect(page.getByText(form.refusals["no-title"])).toBeVisible();
  await frame(page, "Refused, with no title");

  story(
    "The title suggests its identifier, the end of its address, leaving out the small words. Staff can type their own.",
  );
  await page.getByLabel(form.title).fill(title);
  await expect(page.getByRole("textbox", { name: staffVocabulary.publicUrl })).toHaveValue(
    "stop-superintelligence-race",
  );
  await frame(page, "The identifier its title suggests");

  story("Saved, it's made, and its page opens, with Edit in its corner and its letter yet to write.");
  await page.getByRole("button", { name: form.save }).click();
  await expect(page).toHaveURL(`${BASE}/staff/supporters${path}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  await frame(page, "The campaign, made");

  story("Until its letter is published, supporters who find their MP are told the campaign isn't ready.");
  await openLookup(page, BASE, "ZZ9 9ZZ", path);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  await page.getByRole("button", { name: emailYourMpCopy.lookup.button }).click();
  await expect(page).toHaveURL(`${BASE}${path}/write`);
  await expect(page.getByText(emailYourMpCopy.write.notOpen)).toBeVisible();
  await frame(page, "Not open yet");

  story("Edit the letter opens its draft, as any campaign's does. She writes a subject and a line.");
  await page.goto(`${BASE}/staff/supporters${path}`);
  await page.getByRole("link", { name: copy.editLetter }).click();
  await expect(page).toHaveURL(`${BASE}/staff/supporters${path}/letter`);
  await page.getByLabel(mailingsCopy.mailingPages.subject).fill(subject);
  await caretInEmpty(page.getByRole("textbox", { name: mailingsCopy.mailingPages.letter }), 1);
  await page.keyboard.type("Please speak up for a ban on superintelligence.");
  await expect(page.getByRole("status").first()).toHaveText(mailingsCopy.mailingPages.savePill.saved);
  await frame(page, "Its letter, written");

  story("Publish makes it the letter supporters start from.");
  await page.getByRole("button", { name: writer.publish }).click();
  await expect(page).toHaveURL(`${BASE}/staff/supporters${path}`);
  await expect(page.getByRole("region", { name: copy.theLetter })).toContainText(subject);
  await frame(page, "Its letter, published");

  story("Its page on the site is its title over the form, with nothing else of its own.");
  await openLookup(page, BASE, "ZZ9 9ZZ", path);
  await frame(page, "Its page on the site");

  story("A supporter who finds their MP starts from its letter.");
  await page.getByRole("button", { name: emailYourMpCopy.lookup.button }).click();
  await expect(page).toHaveURL(`${BASE}${path}/write`);
  await expect(page.getByLabel(emailYourMpCopy.form.subjectLabel)).toHaveValue(subject);
  await frame(page, "The letter a supporter starts from");
});

test("Staff set a campaign's second send", async ({ page, flowDatabase }) => {
  const words = campaignsCopy.secondSend;
  const path = `${BASE}/staff/supporters/campaigns/pause-superintelligence`;
  story("A campaign's page has a Second send box under its letter. Pause superintelligence has none yet.");
  await logIn(page, flowDatabase, WITH_SUPPORTERS);
  await page.goto(path);
  const box = page.getByRole("region", { name: words.title });
  await expect(box).toContainText(words.none);
  await inView(box);
  await frame(page, "No second send");

  story("Set up asks when it goes, and the line the MP reads above the letter quoted.");
  await box.getByRole("link", { name: words.set }).click();
  await expect(page).toHaveURL(`${path}/second-send`);
  await frame(page, "The second send's form");

  story("It can't be saved without the opening line.");
  await page.getByRole("button", { name: words.save }).click();
  await expect(page.getByText(words.refusals["no-opening"])).toBeVisible();
  await frame(page, "Refused, with no opening line");

  story("With the line written, Save goes back to the campaign, whose box says when the letters go again.");
  await page.getByLabel(words.opening).fill("I wrote to you before Christmas and am writing again.");
  await page.getByRole("button", { name: words.save }).click();
  await expect(page).toHaveURL(path);
  await expect(box).toContainText("I wrote to you before Christmas and am writing again.");
  await inView(box);
  await frame(page, "The second send, set");
});

test("Staff edit and delete a campaign", async ({ page, flowDatabase }) => {
  const form = campaignsCopy.campaignForm;
  story(
    "Staff make a campaign, then press Edit, in the ⋯ menu on its page: its title and ask, and Delete, as no letters are written for it yet.",
  );
  await logIn(page, flowDatabase, WITH_SUPPORTERS);
  await page.goto(`${BASE}/staff/supporters/campaigns/new`);
  await page.getByLabel(form.title).fill("Ban superintelligence");
  await page.getByRole("button", { name: form.save }).click();
  await expect(page).toHaveURL(`${BASE}/staff/supporters/campaigns/ban-superintelligence`);
  await frame(page, "The campaign, Edit at its top right");
  await page.getByRole("link", { name: asksCopy.asks.edit, exact: true }).click();
  await expect(page).toHaveURL(`${BASE}/staff/supporters/campaigns/ban-superintelligence/edit`);
  await expect(page.getByRole("button", { name: form.delete })).toBeVisible();
  await frame(page, "Editing the campaign");

  story("A new title is saved, and its page says it. Its address stays, so links already sent still work.");
  await page.getByLabel(form.title).fill("Ban superintelligence now");
  await page.getByRole("button", { name: form.save }).click();
  await expect(page).toHaveURL(`${BASE}/staff/supporters/campaigns/ban-superintelligence`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ban superintelligence now");
  await frame(page, "Renamed");

  story("Delete asks to be pressed a second time, then the campaign is gone from the list.");
  await page.getByRole("link", { name: asksCopy.asks.edit, exact: true }).click();
  await press(page.getByRole("button", { name: form.delete }));
  await expect(page.getByRole("button", { name: staffVocabulary.deleteIt })).toBeFocused();
  await frame(page, "Delete, pressed once", { window: true });
  await page.getByRole("button", { name: staffVocabulary.deleteIt }).click();
  await expect(page).toHaveURL(`${BASE}/staff/supporters/campaigns`);
  await expect(page.getByRole("link", { name: "Ban superintelligence now" })).toHaveCount(0);
  await frame(page, "The list, without it");
});

test("Asks", async ({ page, request, flowDatabase }) => {
  story("The asks page lists each ask as the mailings page does: who asked, what they answered, and how it stands.");
  await importPoliticians(request, BASE, flowDatabase);
  recordAnswers(flowDatabase);
  await logIn(page, flowDatabase, WITH_SUPPORTERS);
  addPauseaiEmails(flowDatabase);
  await page.goto(`${BASE}/staff/politicians/asks`);
  await frame(page, "The asks");

  story(
    "An ask's page says what they were asked to do and when, then what they answered, a column each, then how we asked.",
  );
  await page.getByRole("link", { name: "Edinburgh conference" }).first().click();
  // The words over its date, as the ask's own page says them: each row of the list has the date after them.
  await expect(page.getByText(asksCopy.asks.toDoWhen.event, { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: asksCopy.asks.page.howWeAsked })).toBeVisible();
  await frame(page, "An event's page");

  story("Pressing an answer's column opens those who gave it as a list: the politicians list, filtered to them.");
  await page.getByRole("link", { name: new RegExp(`^${asksCopy.statuses.going} \\d`) }).click();
  await expect(page).toHaveURL(/\/staff\/politicians\/people\?ask=edinburgh-conference-2026&answer=going/);
  await expect(page.getByRole("row").filter({ hasText: "Morag Example" })).toBeVisible();
  await frame(page, "Those going, on the politicians list");

  story("An ask staff made can be edited, on its own page.");
  addRowTo(flowDatabase, "asks", OUR_LETTER);
  await page.goto(`${BASE}/staff/politicians/asks/our-letter`);
  await expect(page.getByText(asksCopy.asks.page.noWay)).toBeVisible();
  await frame(page, "A letter's page, with nothing yet");
  await page.getByRole("link", { name: asksCopy.asks.edit }).click();
  await expect(page).toHaveURL(`${BASE}/staff/politicians/asks/our-letter/edit`);
  await frame(page, "Its form");
});

test("An ask's pages", async ({ page, flowDatabase }) => {
  story(
    "A hundred and fifty politicians have signed, and twelve declined. Each column shows the first few, and leads to them all as a list.",
  );
  addRowTo(flowDatabase, "asks", OUR_LETTER);
  runSql(
    flowDatabase,
    `WITH people AS (
       INSERT INTO notable_people (kind, airtable_id, name)
       SELECT 'politician', 'recMany' || n, 'Signer ' || lpad(n::text, 3, '0') FROM generate_series(1, 162) n RETURNING id, name
     ), seats AS (
       INSERT INTO politicians (id, house, constituency, party, country)
       SELECT id, 'commons', 'Exampleton ' || right(name, 3), 'Example Party', 'england' FROM people
     )
     INSERT INTO ask_statuses (notable_person_id, ask, ask_kind, status, updated_by)
     SELECT id, 'our-letter', 'letter', CASE WHEN right(name, 3)::int <= 150 THEN 'signed' ELSE 'declined' END, 'jo@pauseai.uk' FROM people`,
  );
  await logIn(page, flowDatabase, WITH_SUPPORTERS);
  await page.goto(`${BASE}/staff/politicians/asks/our-letter`);
  await frame(page, "The columns of those who signed and declined");

  story("Open all as a list leads to the politicians list, filtered to those who signed.");
  await page.getByRole("link", { name: asksCopy.asks.page.allOf(150) }).click();
  await expect(page).toHaveURL(/\/staff\/politicians\/people\?ask=our-letter&answer=signed$/);
  await expect(page.getByText(staffVocabulary.politicians(150))).toBeVisible();
  await frame(page, "Those who signed, on the politicians list");

  story("One who declined has since retired. Their column says so, and its list includes those out of office.");
  runSql(flowDatabase, "UPDATE notable_people SET status = 'retired' WHERE name = 'Signer 151'");
  await page.goto(`${BASE}/staff/politicians/asks/our-letter`);
  await expect(page.getByText(`Example Party · ${staffVocabulary.personStatuses.retired}`)).toBeVisible();
  await frame(page, "One who declined, retired");
  await page.getByRole("link", { name: asksCopy.asks.page.allOf(12) }).click();
  await expect(page).toHaveURL(/\/staff\/politicians\/people\?ask=our-letter&answer=declined&status=any$/);
  await expect(page.getByText(staffVocabulary.politicians(12))).toBeVisible();
  await frame(page, "Those who declined, in office or not");
});

test("Sent emails", async ({ page, flowDatabase }) => {
  opensClosedPages();
  story("Sent emails lists every email the site has sent: what it was, who it was to and from, and how it went.");
  await sentLetterId(page, flowDatabase, madeUpAddress("Jane Smith", 42));
  await logIn(page, flowDatabase, EVERYTHING);
  await page.goto(`${BASE}/staff/admin/sent-emails`);
  await expect(page.getByRole("link", { name: "Jane Smith" }).first()).toBeVisible();
  await frame(page, "The sent emails");

  story("Staff can search by address or subject, and filter by kind.");
  await addFilter(page, oversightCopy.sentEmails.filters.purpose, oversightCopy.sentEmails.purposes.letter);
  await expect(page).toHaveURL(/purpose=letter/);
  await frame(page, "Only letters");

  story("Only those with Sent emails ticked can open it.");
  await logIn(page, flowDatabase, WITH_SUPPORTERS);
  await page.goto(`${BASE}/staff/admin/sent-emails`);
  await expectClosed(page, "admin/sent-emails");
});

test("A new ask", async ({ page, flowDatabase }) => {
  story("Staff add an ask from the asks page: an event, a winter reception.");
  await logIn(page, flowDatabase);
  const asks = asksCopy.asks;
  await page.goto(`${BASE}/staff/politicians/asks`);
  await frame(page, "The asks");
  await page.getByRole("link", { name: asks.newTitle }).click();
  await press(page.getByRole("radio", { name: asks.kinds.event }));
  await page.getByLabel(asks.byKind.event.title).fill("Winter reception");
  await chooseDay(page.getByRole("button", { name: asks.byKind.event.date }), "2026-12-09");
  await frame(page, "The new ask, filled in");
  await page.getByRole("button", { name: asks.save }).click();
  await expect(page.getByText(asks.notices.added)).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Winter reception" })).toBeVisible();
  await frame(page, "The ask, added");

  story("They edit it to add the event's web address. Its title links there.");
  await page.getByRole("link", { name: "Winter reception" }).click();
  await press(page.getByRole("link", { name: asks.edit }));
  await expect(page.getByText("winter-reception-dec-2026", { exact: true })).toBeVisible();
  await page.getByLabel(asks.byKind.event.url).fill("https://luma.com/winter");
  await page.getByRole("button", { name: asks.save }).click();
  // Back on the list, saying so: the link alone can be there before the list is what's shown.
  await expect(page.getByText(asks.notices.saved)).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(asks.title);
  await expect(page.getByRole("link", { name: "Winter reception" })).toHaveAttribute(
    "href",
    "/staff/politicians/asks/winter-reception-dec-2026",
  );
  await frame(page, "The ask, changed");
  story("Then they delete it. Delete asks to be pressed a second time.");
  await page.getByRole("link", { name: "Winter reception" }).click();
  await press(page.getByRole("link", { name: asks.edit }));
  await press(page.getByRole("button", { name: asks.delete }));
  await expect(page.getByRole("button", { name: staffVocabulary.deleteIt })).toBeFocused();
  await frame(page, "Delete, pressed once", { window: true });
  await page.getByRole("button", { name: staffVocabulary.deleteIt }).click();
  await expect(page.getByText(asks.notices.deleted)).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Winter reception" })).toHaveCount(0);
  await frame(page, "The ask, deleted");
});
