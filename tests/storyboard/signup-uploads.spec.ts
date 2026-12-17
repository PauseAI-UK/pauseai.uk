import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { runSql } from "@/scripts/fresh-database.mjs";
import { sql } from "../build";
import { ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { logIn, logInAsStaff, staffEmail, WITH_SUPPORTERS } from "./login-steps";
import { addStaffAccountAt, visitAs } from "./organisation-steps";
import { newestEmail } from "./outbox-steps";
import { importCivicrm, importFromLuma, importLuma, lumaGuest } from "./supporter-steps";
import { emailFrame } from "./email-frame";
import { BASE, expect, frame, story, test } from "./fixtures";
import type { Section } from "./report/frames";
import { addRowTo } from "./rows";
import { shellCopy } from "@/app/(staff)/staff/_components/shell/copy";
import { supportersCopy } from "@/app/(staff)/staff/_components/supporters/copy";
import { inView } from "./settle";

export const section: Section = { name: "Import sign-ups", part: "Staff pages", order: 55 };

// Uploading a CSV of paper sign-ups, of a WhatsApp group, or a bulk upload's list, on files written different ways
// (tests/fixtures/signup-uploads/) and the fixture Luma calendar, whose five
// guests are at every event. Each flow on its own database.

const copy = supportersCopy.signupUpload;
const EVENT = /PauseAI London: Protest at Parliament/;
/** The protest's ID on Luma. */
const PROTEST = "evt-fixture-london-protest";
const FILES = join(__dirname, "..", "fixtures", "signup-uploads");

type Kind = keyof typeof SIGNUP_KIND_NAMES;
const SIGNUP_KIND_NAMES = { paper: copy.kind.paper, whatsapp: copy.kind.whatsapp };

/** Goes to the page and picks what's being imported, paper sign-ups unless it's a WhatsApp group. */
async function openImport(page: Page, kind: Kind = "paper") {
  await page.goto(`${BASE}/staff/supporters/import-sign-ups`);
  await page.getByRole("radio", { name: SIGNUP_KIND_NAMES[kind] }).click();
}

/** Opens the page, as a staff member with the supporters permission, and picks what's being imported. */
async function openUpload(page: Page, database: string, kind: Kind = "paper") {
  await logIn(page, database, WITH_SUPPORTERS);
  await openImport(page, kind);
}

/** Chooses one of the fixture files, and gives the note any upload needs. */
async function chooseFile(page: Page, name: string, note = "Flyering at Camden Town") {
  await page.getByLabel(copy.drop.label).setInputFiles({
    name,
    mimeType: "text/csv",
    buffer: readFileSync(join(FILES, name)),
  });
  await page.getByRole("textbox", { name: copy.form.note }).fill(note);
}

/** Chooses the column saying who's going, then finds the event by typing part of its name, and picks it. */
async function chooseEvent(page: Page, column: string) {
  await page.getByRole("combobox", { name: copy.form.eventColumn }).selectOption(column);
  await page.getByRole("searchbox", { name: copy.form.findEvent }).fill("Protest");
  await page.getByRole("button", { name: EVENT }).click();
}

/** Waits for the preview to finish working out what will happen, so a frame never catches it part-way. */
async function previewWorkedOut(page: Page) {
  await expect(page.getByText(copy.preview.loading)).toHaveCount(0);
}

/**
 * The foot of the page, where the preview is: choosing an event leaves the
 * window wherever the page's change in height put it, a different place each run.
 */
async function atFoot(page: Page) {
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));
}

test("A flyering file, linked to an event", async ({ page, flowDatabase, request }) => {
  await importLuma(request, BASE);
  story("Staff open Import sign-ups, under Supporters in the navigation. First it asks where the people signed up.");
  await logIn(page, flowDatabase, WITH_SUPPORTERS);
  await page.goto(`${BASE}/staff/supporters/people`);
  // On a phone the navigation is behind the bar's menu.
  const navLink = page.getByRole("link", { name: new RegExp(`^${shellCopy.nav.parts["supporters/import-sign-ups"]}`) });
  if (!(await navLink.first().isVisible())) await page.locator("nav details > summary").click();
  await navLink.filter({ visible: true }).click();
  await expect(page.getByRole("heading", { name: copy.title, level: 1 })).toBeVisible();
  await frame(page, "Where they signed up");

  story("They choose paper sign-ups. Before any file, the page says what it needs.");
  await page.getByRole("radio", { name: copy.kind.paper }).click();
  await frame(page, "Before a file: its five steps");

  story("Every column name it understands, and the values each can hold, open in a section of their own.");
  await page.getByRole("button", { name: copy.help.more }).click();
  await frame(page, "All column names and values");
  await page.getByRole("button", { name: copy.help.less }).click();

  story("They drop in a file. Name, email, postcode and phone are understood. Other columns are ignored.");
  await chooseFile(page, "street-flyering.csv");
  await previewWorkedOut(page);
  await frame(page, "What each column will do");

  story("They choose the column saying who's going, then the event it's for.");
  await chooseEvent(page, "Saturday march");
  await previewWorkedOut(page);
  await atFoot(page);
  await frame(page, "The event, its column and a note");

  story("What will happen to everyone is worked out as soon as there's a file and a note, at the foot of the page.");
  await expect(page.getByRole("button", { name: copy.preview.importNow(5, 1) })).toBeVisible();
  await previewWorkedOut(page);
  await atFoot(page);
  await frame(page, "The preview: one long table");

  story("Importing adds the five, and registers the one who wasn't going yet.");
  await page.getByRole("button", { name: copy.preview.importNow(5, 1) }).click();
  await expect(page.getByRole("heading", { name: copy.result.title("street-flyering.csv") })).toBeVisible();
  await expect(page.getByText(copy.result.luma.added, { exact: true })).toHaveCount(1);
  await frame(page, "What the upload did");

  story("The person's own page shows the form they filled in, with the note, and permission to contact them.");
  await page.getByRole("link", { name: "Robin Newcomer" }).click();
  await page
    .locator("summary", { has: page.getByRole("heading", { name: supportersCopy.supporters.detail.activityTitle }) })
    .click();
  await expect(page.getByText("Flyering at Camden Town")).toBeVisible();
  await frame(page, "On the supporter's page");

  story("The page links to every import so far, by the date on the forms.");
  await page.goto(`${BASE}/staff/supporters/import-sign-ups`);
  await page.getByRole("link", { name: copy.uploads.see }).click();
  await expect(page.getByRole("link", { name: "Flyering at Camden Town" })).toBeVisible();
  await frame(page, "Past imports");
});

test("A big file", async ({ page, flowDatabase, request }) => {
  await importLuma(request, BASE);
  story(
    "A hundred sign-ups from a cheese vigil's stall, linked to an event, with all the mistakes a pile of paper has. Those held back are at the top.",
  );
  await openUpload(page, flowDatabase);
  await chooseFile(page, "cheesemouse.csv", "Cheese vigil stall");
  await chooseEvent(page, "5 Dec cheese vigil");
  const importNow = page.getByRole("button", { name: /^Import \d+ people and register \d+ on Luma/ });
  await expect(importNow).toBeEnabled();
  await previewWorkedOut(page);
  await inView(page.getByRole("heading", { name: copy.steps.check }));
  await frame(page, "What will happen, those held back first");

  story("Importing them all.");
  await importNow.click();
  await expect(page.getByRole("heading", { name: copy.result.title("cheesemouse.csv") })).toBeVisible();
  await frame(page, "A hundred imported");
});

test("A spreadsheet's own export, with no event", async ({ page, flowDatabase }) => {
  story(
    "This file has semicolons, a title over its headings, a heading in capitals, and emails written all sorts of ways. It's still read.",
  );
  await openUpload(page, flowDatabase);
  await chooseFile(page, "stall-export.csv");
  await expect(page.getByRole("button", { name: copy.preview.importOnly(3) })).toBeVisible();
  await previewWorkedOut(page);
  await frame(page, "Its columns, read");

  story("With no event, nobody goes on Luma.");
  await expect(page.getByRole("button", { name: copy.preview.importOnly(3) })).toBeVisible();
  await frame(page, "The preview, with nobody on Luma");

  await page.getByRole("button", { name: copy.preview.importOnly(3) }).click();
  await expect(page.getByRole("heading", { name: copy.result.title("stall-export.csv") })).toBeVisible();
  await frame(page, "All three imported");
});

test("A file with a column it won't guess at", async ({ page, flowDatabase, request }) => {
  await importLuma(request, BASE);
  story(
    "A tab-separated file with a favourite colour. That column goes nowhere, and there's nothing to link to an event.",
  );
  await openUpload(page, flowDatabase);
  await chooseFile(page, "volunteers.tsv");
  await expect(page.getByText(copy.form.noEventColumn)).toBeVisible();
  await expect(page.getByRole("searchbox", { name: copy.form.findEvent })).toBeDisabled();
  await previewWorkedOut(page);
  await frame(page, "No column to link an event to");
});

test("Rows held back, fixed and uploaded again", async ({ page, flowDatabase }) => {
  const problem = addRowTo(flowDatabase, "email_problems", { address: "blocked.person@example.com", can_reset: true });
  addRowTo(flowDatabase, "email_blocks", { address: "blocked.person@example.com", problem_id: problem.id });
  story(
    "Two rows in this file are fine, one of them with no name. Each of the others has something the site won't guess at.",
  );
  await openUpload(page, flowDatabase);
  await chooseFile(page, "needs-fixing.csv");
  await expect(page.getByText(copy.preview.problems["bad-phone"])).toBeVisible();
  await frame(page, "Those held back, and why");

  story("Importing goes ahead with the two that are fine. The rest are fixed in the spreadsheet.");
  await page.getByRole("button", { name: copy.preview.importOnly(2) }).click();
  await expect(page.getByRole("heading", { name: copy.result.title("needs-fixing.csv") })).toBeVisible();
  await frame(page, "Two imported, six held back");

  story("Fixed, the whole file goes in again. The two already in aren't added twice.");
  await openImport(page);
  await chooseFile(page, "fixed.csv");
  await expect(page.getByRole("button", { name: copy.preview.importOnly(4) })).toBeVisible();
  await expect(page.getByText(copy.preview.happens.alreadyImported).first()).toBeVisible();
  await frame(page, "The fixed file: two already imported");

  story("Uploaded a third time, there's nothing left to do.");
  await page.getByRole("button", { name: copy.preview.importOnly(4) }).click();
  await expect(page.getByRole("heading", { name: copy.result.title("fixed.csv") })).toBeVisible();
  await openImport(page);
  await chooseFile(page, "fixed.csv");
  await expect(page.getByText(copy.preview.nothing)).toBeVisible();
  await frame(page, "Nothing to import");
});

test("Files it refuses", async ({ page, flowDatabase }) => {
  story("A file with no column of emails can't be anyone, and the page says what it found.");
  await openUpload(page, flowDatabase);
  await chooseFile(page, "petition.csv");
  await expect(
    page.getByText(copy.refused.missing(copy.help.fields.email.label, "Signed at, Comment, Signature")),
  ).toBeVisible();
  await frame(page, "No email");

  story("With two columns that could each be the email, it won't pick one.");
  await chooseFile(page, "two-emails.csv");
  await expect(page.getByText(copy.refused.clash(copy.help.fields.email.label, "Email, E-mail address"))).toBeVisible();
  await frame(page, "Two columns for the email");

  story("A spreadsheet's own file isn't a CSV.");
  await page
    .getByLabel(copy.drop.label)
    .setInputFiles({ name: "signups.xlsx", mimeType: "application/octet-stream", buffer: Buffer.from("PK") });
  await expect(page.getByText(copy.drop.notCsv("signups.xlsx"))).toBeVisible();
  await frame(page, "Not a CSV");
});

test("What Luma says", async ({ page, flowDatabase, request }) => {
  await importLuma(request, BASE);
  story("Luma takes one guest here, and skips another who's left the calendar. They're imported either way.");
  await openUpload(page, flowDatabase);
  await chooseFile(page, "luma-skips.csv");
  await chooseEvent(page, "Going");
  await page.getByRole("button", { name: copy.preview.importNow(2, 2) }).click();
  await expect(page.getByText(copy.result.luma.skipped)).toBeVisible();
  await frame(page, "Luma skips one");

  story("When Luma fails, the person is kept, and the page says to upload again to retry.");
  await openImport(page);
  await chooseFile(page, "luma-fails.csv");
  await chooseEvent(page, "Going");
  await page.getByRole("button", { name: copy.preview.importNow(1, 1) }).click();
  await expect(page.getByText(copy.result.luma.failed)).toBeVisible();
  await frame(page, "Luma fails");

  story("Uploading again tries Luma again, without adding them twice.");
  await openImport(page);
  await chooseFile(page, "luma-fails.csv");
  await chooseEvent(page, "Going");
  await expect(page.getByRole("button", { name: copy.preview.importNow(0, 1) })).toBeVisible();
  await previewWorkedOut(page);
  await atFoot(page);
  await frame(page, "Trying Luma again");
});

test("Something changes before importing", async ({ page, flowDatabase, request }) => {
  await importLuma(request, BASE);
  story("Staff look at what a file will do. While they read it, Robin registers for the event on Luma.");
  await openUpload(page, flowDatabase);
  await chooseFile(page, "street-flyering.csv");
  await chooseEvent(page, "Saturday march");
  const before = page.getByRole("button", { name: copy.preview.importNow(5, 1) });
  await expect(before).toBeVisible();
  const robin = { name: "Robin Newcomer", email: "robin.newcomer@example.com" };
  await importFromLuma(request, flowDatabase, [], { [PROTEST]: [lumaGuest(PROTEST, robin, "2026-10-16T11:58:00Z")] });
  story("Pressing Import does nothing yet, and shows what would happen now.");
  await before.click();
  await expect(page.getByText(copy.preview.changed)).toBeVisible();
  await expect(page.getByRole("button", { name: copy.preview.importNow(5, 0) })).toBeVisible();
  await atFoot(page);
  await frame(page, "What would happen now");
});

test("Someone with “No bulk emails” signs up", async ({ page, flowDatabase, request }) => {
  await importCivicrm(request, BASE);
  runSql(flowDatabase, "UPDATE civicrm_contacts SET do_not_email = true WHERE email = 'owen.member@example.com'");
  story(
    "Signing a paper form is joining the list, but Rhea has “No bulk emails”, so the preview says she'll be emailed, once, how to lift it, and where and when the email will say she signed, which change as they're typed. Owen has “Do not email”, so won't hear from us at all.",
  );
  await openUpload(page, flowDatabase);
  await chooseFile(page, "no-bulk.csv", "Leeds Christmas market");
  // The line up to where she signed, which the form's date fills in.
  const notices = copy.preview.summary.notices(1, "\0").split("\0")[0];
  await expect(page.getByText(notices, { exact: false })).toBeVisible();
  await previewWorkedOut(page);
  // On a phone the table scrolls sideways: across to what will happen, where the marks are.
  await inView(page.getByText(copy.preview.happens.notice));
  await atFoot(page);
  await frame(page, "The preview, marking who's emailed");
  story("Importing sends Rhea the email.");
  await page.getByRole("button", { name: copy.preview.importOnly(3) }).click();
  await expect(page.getByRole("heading", { name: copy.result.title("no-bulk.csv") })).toBeVisible();
  const email = newestEmail(
    (one) => one.To === "rhea.member@example.com" && /Leeds Christmas market/.test(one.TextBody),
  )!;
  await emailFrame(page, email, "The email to Rhea");
});

test("A local WhatsApp group", async ({ page, flowDatabase }) => {
  story(
    "An admin of our WhatsApp community exports the Oxford group's members: profile names and numbers. Staff choose WhatsApp community at the top of Import sign-ups.",
  );
  await openUpload(page, flowDatabase, "whatsapp");
  await frame(page, "Importing a WhatsApp group: its name");

  story(
    "They give the group's name, and drop in the file: names and phone numbers, and a column they added with the group's town.",
  );
  await page.getByRole("textbox", { name: copy.form.group }).fill("PauseAI UK Oxford");
  await page.getByLabel(copy.drop.label).setInputFiles({
    name: "oxford-whatsapp.csv",
    mimeType: "text/csv",
    buffer: readFileSync(join(FILES, "oxford-whatsapp.csv")),
  });
  await previewWorkedOut(page);
  await frame(page, "The group's file read");

  story(
    "Everyone with a number goes in, as a yes to newsletter texts, which they agreed to on joining. A row with no number, or one already on another row, is held back.",
  );
  await expect(page.getByRole("button", { name: copy.preview.importOnly(3) })).toBeVisible();
  await atFoot(page);
  await frame(page, "What will happen to each member");

  story("Importing makes a supporter of each, known by their number.");
  await page.getByRole("button", { name: copy.preview.importOnly(3) }).click();
  await expect(page.getByRole("heading", { name: copy.result.title("oxford-whatsapp.csv") })).toBeVisible();
  await frame(page, "What the group's upload did");

  story("A member's page has their WhatsApp name, no email, the group in their history, and newsletter texts.");
  await page.getByRole("link", { name: "Marie" }).click();
  await page
    .locator("summary", { has: page.getByRole("heading", { name: supportersCopy.supporters.detail.activityTitle }) })
    .click();
  await expect(page.getByRole("link", { name: "PauseAI UK Oxford" })).toBeVisible();
  await frame(page, "A WhatsApp member's page");

  story("Everything we hold about them has the town from their row of the file, which is where the site puts them.");
  const everything = page.locator("summary", {
    has: page.getByRole("heading", { name: supportersCopy.supporters.detail.everythingTitle }),
  });
  await everything.click();
  const town = page
    .getByRole("row")
    .filter({ hasText: supportersCopy.supporters.detail.city })
    .filter({ hasText: "Oxford" });
  await expect(town).toBeVisible();
  await inView(town);
  await frame(page, "Their town, among everything we hold", { window: true });
});

test("Changing where they signed up", async ({ page, flowDatabase }) => {
  story("Staff drop in a paper sign-up file, then see it's a WhatsApp group's, and choose that instead.");
  await openUpload(page, flowDatabase);
  await chooseFile(page, "street-flyering.csv");
  await expect(page.getByLabel(copy.drop.label)).toHaveCount(0);
  await frame(page, "A paper file chosen");
  story("The file was chosen for paper, so it goes, to choose again for the group; what's typed stays.");
  await page.getByRole("radio", { name: copy.kind.whatsapp }).click();
  await expect(page.getByText(copy.drop.title)).toBeVisible();
  await frame(page, "WhatsApp chosen: the file to choose again");
});

test("Safe AI Alliance US's list, and a longer copy of it", async ({ page, flowDatabase }) => {
  const alliance = ALLIANCE_ORGANISATION;
  addStaffAccountAt(flowDatabase, alliance, staffEmail(), ["supporters"]);
  await visitAs(page, alliance);
  story(
    "Safe AI Alliance US has a list of people who signed up on pauseai.info, with a ZIP code for some. Its staff open Import sign-ups, which offers paper forms and a bulk upload, and choose a bulk upload. The file's columns are named as the US names them.",
  );
  await logInAsStaff(page, BASE, staffEmail(), "/staff/supporters/import-sign-ups");
  await expect(page.getByRole("radio", { name: copy.kind.whatsapp })).toHaveCount(0);
  await page.getByRole("radio", { name: copy.kind.bulk }).click();
  await frame(page, "A bulk upload chosen, of paper forms and a bulk upload");

  story("Every column name it understands, a ZIP code's and a state's among them.");
  await page.getByRole("button", { name: copy.help.more }).click();
  await frame(page, "All column names and values, as the US names them");
  await page.getByRole("button", { name: copy.help.less }).click();

  story(
    "They choose the file and describe it. Its Phone column is ignored, as a bulk upload is for email alone. Each column it uses is named as the US names it.",
  );
  const choose = async (name: string) => {
    await page.getByLabel(copy.drop.label).setInputFiles({
      name,
      mimeType: "text/csv",
      buffer: readFileSync(join(FILES, name)),
    });
    await page.getByRole("textbox", { name: copy.form.bulk.note }).fill("Sign-ups from pauseai.info");
  };
  await choose("treaty-list.csv");
  await expect(page.getByRole("row", { name: /^phone/ }).getByText(copy.columns.ignored)).toBeVisible();
  // The preview below is worked out after the columns show, so the frame waits for it.
  await expect(page.getByRole("button", { name: copy.preview.importOnly(4) })).toBeVisible();
  await previewWorkedOut(page);
  await frame(page, "Its columns: Phone ignored");

  story(
    "Priya's ZIP code lost its leading zero in a spreadsheet, and gets it back: 02139. Tom's, 123, can't be one, so he goes in without it.",
  );
  await expect(page.getByRole("button", { name: copy.preview.importOnly(4) })).toBeVisible();
  await previewWorkedOut(page);
  await expect(page.getByRole("cell", { name: "02139" })).toBeVisible();
  await expect(page.getByText(copy.preview.warnings["bad-postcode"]("ZIP code"))).toBeVisible();
  await atFoot(page);
  await frame(page, "Everyone on the list, to be emailed and not texted");

  story("Importing adds all four. Dana's page says where she came from, and that she can be emailed.");
  await page.getByRole("button", { name: copy.preview.importOnly(4) }).click();
  await expect(page.getByRole("heading", { name: copy.result.title("treaty-list.csv") })).toBeVisible();
  await frame(page, "What the upload did");
  await page.getByRole("link", { name: "Dana Rivers" }).click();
  await page
    .locator("summary", { has: page.getByRole("heading", { name: supportersCopy.supporters.detail.activityTitle }) })
    .click();
  await expect(page.getByText("Sign-ups from pauseai.info")).toBeVisible();
  await frame(page, "Dana's page");

  story(
    "Later the list is longer by two. One of them, Kim, was erased at her request, so she's held back. Uploading the longer copy adds only the new person.",
  );
  addRowTo(flowDatabase, "email_erased", {
    email_hash: sql("email_hash('kim.gone@example.com')"),
    org_id: alliance.id,
  });
  await page.goto(`${BASE}/staff/supporters/import-sign-ups`);
  await page.getByRole("radio", { name: copy.kind.bulk }).click();
  await choose("treaty-list-longer.csv");
  await expect(page.getByRole("button", { name: copy.preview.importOnly(1) })).toBeVisible();
  await previewWorkedOut(page);
  await expect(page.getByText(copy.preview.problems["erased-email"])).toBeVisible();
  await inView(page.getByText(copy.preview.problems["erased-email"]));
  await frame(page, "Kim held back, as she asked to be forgotten");
  await atFoot(page);
  await frame(page, "Four already imported, one new");
});

test("Safe AI Alliance US's paper forms", async ({ page, flowDatabase }) => {
  const alliance = ALLIANCE_ORGANISATION;
  addStaffAccountAt(flowDatabase, alliance, staffEmail(), ["supporters"]);
  await visitAs(page, alliance);
  story(
    "Safe AI Alliance US's volunteers collected sign-ups on paper at a stall in San Francisco. Its staff choose paper forms, and the page asks for a ZIP code and a state, as the US names them.",
  );
  await logInAsStaff(page, BASE, staffEmail(), "/staff/supporters/import-sign-ups");
  await page.getByRole("radio", { name: copy.kind.paper }).click();
  await page.getByRole("button", { name: copy.help.more }).click();
  await frame(page, "Paper forms: every column name, as the US names them");
  await page.getByRole("button", { name: copy.help.less }).click();

  story("They drop in the file. Each phone number is read as a US one, however it's written.");
  await chooseFile(page, "treaty-paper.csv", "Stall at Dolores Park");
  await expect(page.getByRole("button", { name: copy.preview.importOnly(3) })).toBeVisible();
  await previewWorkedOut(page);
  await atFoot(page);
  await frame(page, "Three to import, with their numbers");

  story("Importing adds all three. Maya's page says she signed a paper form at the stall.");
  await page.getByRole("button", { name: copy.preview.importOnly(3) }).click();
  await expect(page.getByRole("heading", { name: copy.result.title("treaty-paper.csv") })).toBeVisible();
  await page.getByRole("link", { name: "Maya Chen" }).click();
  await page
    .locator("summary", { has: page.getByRole("heading", { name: supportersCopy.supporters.detail.activityTitle }) })
    .click();
  await expect(page.getByText("Stall at Dolores Park")).toBeVisible();
  await frame(page, "Maya's page");
});

test("A big WhatsApp group", async ({ page, flowDatabase, request }) => {
  // Mara, a member, from CiviCRM; and the number of someone erased who's still in the group.
  await importCivicrm(request, BASE);
  addRowTo(flowDatabase, "whatsapp_erased", { number_hash: sql("whatsapp_number_hash('+447700900999')") });
  story(
    "The whole community's export, a hundred members, with no town: profile names with emoji and WhatsApp's hidden marks, numbers written every way, some from abroad, a member already known, one who asked to be forgotten, and numbers that can't be used. Those held back are at the top.",
  );
  await openUpload(page, flowDatabase, "whatsapp");
  await page.getByRole("textbox", { name: copy.form.group }).fill("PauseAI UK community");
  await page.getByLabel(copy.drop.label).setInputFiles({
    name: "squeak-chat.csv",
    mimeType: "text/csv",
    buffer: readFileSync(join(FILES, "squeak-chat.csv")),
  });
  const importNow = page.getByRole("button", { name: /^Import \d+ people$/ });
  await expect(importNow).toBeEnabled();
  await previewWorkedOut(page);
  await inView(page.getByRole("heading", { name: copy.steps.check }));
  await frame(page, "What will happen to the group, those held back first");

  story("Importing them all.");
  await importNow.click();
  await expect(page.getByRole("heading", { name: copy.result.title("squeak-chat.csv") })).toBeVisible();
  await frame(page, "The group imported");
});
