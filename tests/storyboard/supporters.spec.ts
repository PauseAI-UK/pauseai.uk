import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { FIXTURE_NOW } from "@/lib/server/fixtures/fixture-env.mjs";
import { FORMS } from "@/lib/supporters/forms";
import { campaigns } from "@/lib/content/pauseai-uk/email-your-mp";
import type { APIRequestContext, Page } from "@playwright/test";
import { emailSettingsCopy } from "@/lib/content/pauseai-uk/email-settings";
import { marchSignupCopy } from "@/lib/content/pauseai-uk/march-signup";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import type { Reason, Topic } from "@/lib/supporters/contact-permissions";
import { staffDate } from "@/lib/staff-time";
import { TEST_MPS } from "@/lib/politicians/test-mps";
import { runSql } from "@/scripts/fresh-database.mjs";
import { sql } from "../build";
import { lumaPersonWebhook, lumaWebhookHeaders } from "../luma-webhooks";
import { fillLetter, lookUpTestMp, sendLetter } from "./letter-steps";
import { addFilter, changeFilter } from "./list-steps";
import {
  addStaffAccount,
  EVERYTHING,
  expectClosed,
  logInAsStaff,
  opensClosedPages,
  staffEmail,
  WITH_SUPPORTERS,
} from "./login-steps";
import { importPoliticians } from "./politician-steps";
import { postComplaint } from "./postmark-steps";
import { followLuma, importCivicrm, importLuma } from "./supporter-steps";
import { fakeTurnstile } from "./turnstile-steps";
import { BASE, expect, madeUpAddress, frame, story, test } from "./fixtures";
import { inView, openBubble, openGroup, reload } from "./settle";
import type { Section } from "./report/frames";
import { addRowTo } from "./rows";
import { supportersCopy } from "@/app/(staff)/staff/_components/supporters/copy";
import { erasureCopy } from "@/lib/erasure/copy";
import { politiciansCopy } from "@/app/(staff)/staff/_components/politicians/copy";
import { lettersCopy } from "@/app/(staff)/staff/_components/letters/copy";
import { notesCopy } from "@/app/(staff)/staff/_components/notes/copy";
import { emailCopy } from "@/lib/email/copy";

export const section: Section = { name: "Supporters", part: "Staff pages", order: 50 };

// The supporter pages, behind the supporters permission, on the fixture
// Luma calendar (five guests at every event, three contacts) and the
// letters a flow writes. Each flow on its own database.

/** Gives this flow's staff member the supporters permission, then logs them in. */
async function logInWithSupporters(page: Page, database: string) {
  addStaffAccount(database, staffEmail(), WITH_SUPPORTERS);
  await logInAsStaff(page, BASE, staffEmail());
}

const copy = supportersCopy.supporters;

/**
 * Posts one of Luma's calendar.person webhooks for `email`, signed with the
 * fixture build's secret at its fixed clock, which is what its five-minute
 * window is measured against.
 */
async function postLumaWebhook(
  request: APIRequestContext,
  base: string,
  type: "calendar.person.unsubscribed" | "calendar.person.subscribed",
  email: string,
  webhookId: string,
) {
  const body = JSON.stringify(lumaPersonWebhook(type, email));
  const res = await request.post(`${base}/api/luma/webhook`, {
    headers: lumaWebhookHeaders(body, new Date(FIXTURE_NOW), webhookId),
    data: body,
  });
  if (!res.ok()) throw new Error(`Luma webhook on ${base} failed: ${res.status()} ${await res.text()}`);
  return (await res.json()) as { recorded: boolean };
}

/** A reason's words on a supporter's page, from `source`, without its date, which a flow's fixture data moves. */
function said(reason: Reason, source: string, topic?: Topic): string {
  const { reasons, sources } = copy.detail.permissions;
  return (reasons[reason]?.("", sources[source], topic) ?? "").replace(/[, ]*(by|since)?\s*$/, "");
}

/** Opens everything we hold of a supporter, folded at the foot of their page, with the erase button at its end. */
async function openEverything(page: Page) {
  await page.locator("summary", { has: page.getByRole("heading", { name: copy.detail.everythingTitle }) }).click();
}

/** Opens a supporter's history, folded at the foot of their page. */
async function openHistory(page: Page) {
  await page.locator("summary", { has: page.getByRole("heading", { name: copy.detail.activityTitle }) }).click();
}

test("Without Supporters", async ({ page, flowDatabase }) => {
  opensClosedPages();
  story(
    "Staff who can't open Supporters have no Supporters link. The supporters list, and a supporter's page, each say they can't open it.",
  );
  addStaffAccount(flowDatabase, staffEmail());
  await logInAsStaff(page, BASE, staffEmail(), "/staff");
  // The sidebar (behind the bar's menu on a phone, so read from the DOM) has no link to it.
  await expect(page.locator('nav a[href="/staff/supporters/people"]')).toHaveCount(0);
  await page.goto(`${BASE}/staff/supporters/people`);
  await expectClosed(page, "supporters/people");
  await page.goto(`${BASE}/staff/supporters/people/1`);
  await expectClosed(page, "supporters/people");
});

test("Filtering supporters", async ({ page, request, flowDatabase }) => {
  story(
    "Staff with the Supporters permission open Supporters. Everyone the Luma import found is there, the newest activity first.",
  );
  await importLuma(request, BASE);
  await logInWithSupporters(page, flowDatabase);
  await page.goto(`${BASE}/staff/supporters/people`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(copy.title);
  // Five guests, a contact who never registered, and a host who never registered.
  await expect(page.getByText(copy.total(7), { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Fay Follower" })).toBeVisible();
  await frame(page, "The supporters list");
  story("They search for an address. Every supporter here has one at fixture@example, so all seven stay.");

  // The search waits for its button; a filter applies as soon as it's chosen, keeping the search.
  await page.getByRole("searchbox", { name: copy.filters.search }).fill("fixture@example");
  await page.getByRole("button", { name: staffVocabulary.search }).click();
  await expect(page).toHaveURL(/\/staff\/supporters\/people\?q=fixture%40example$/);
  // Every one of them has an address at fixture@example.
  await expect(page.getByText(copy.total(7), { exact: true })).toBeVisible();
  await frame(page, "The list, searched");
  story(
    "They filter to those with Luma events among their activities, and sort by name. Five registered for an event. The one with no name comes last.",
  );
  await addFilter(page, copy.columns.badges, copy.badges.registered);
  await expect(page).toHaveURL(/\/staff\/supporters\/people\?q=fixture%40example&activity=registered$/);
  await page.getByRole("link", { name: copy.columns.name, exact: true }).click();
  await expect(page).toHaveURL(/sort=name/);
  await expect(page.getByRole("link", { name: "Fay Follower" })).toHaveCount(0);
  // Five: the fifth guest declined every event; the host with no name never registered, but hosts one.
  await expect(page.getByText(copy.total(5), { exact: true })).toBeVisible();
  const names = await page.locator("tbody").getByRole("link").allTextContents();
  // By name, the one with none last.
  const named = names.filter((name) => name !== copy.noName);
  expect(names).toEqual([...named.sort(), copy.noName]);
  await frame(page, "The list, filtered and sorted by name");
  story(
    "They change the filter to those who wrote to their MP. Nobody has yet. The list is still there, with no supporters, and its one row says so.",
  );

  await changeFilter(page, `${copy.columns.badges}: ${copy.badges.registered}`, copy.badges.letter);
  await expect(page.getByText(copy.total(0), { exact: true })).toBeVisible();
  await expect(page.getByRole("table").getByText(copy.none)).toBeVisible();
  await frame(page, "The list, with nobody in it");

  story("Clear filters, in that row as in the bar over the list, takes away the search, the filters and the sort.");
  // Reset clears every filter, and the sort.
  await expect(page.getByRole("link", { name: staffVocabulary.resetFilters })).toHaveCount(2);
  await page.getByRole("table").getByRole("link", { name: staffVocabulary.resetFilters }).click();
  await expect(page).toHaveURL(`${BASE}/staff/supporters/people`);
  await expect(page.getByText(copy.total(7), { exact: true })).toBeVisible();
  await expect(page.getByRole("searchbox", { name: copy.filters.search })).toHaveValue("");
  await expect(page.getByRole("button", { name: `${copy.columns.badges}: ${copy.badges.letter}` })).toHaveCount(0);
  await frame(page, "The supporters list, cleared");

  story("Clicking the Name heading sorts the list by name. Clicking it again reverses it.");
  // A heading sorts the list; clicking it again reverses it.
  await page.getByRole("link", { name: copy.columns.name, exact: true }).click();
  await expect(page).toHaveURL(/sort=name&dir=asc/);
  expect(await page.locator("tbody").getByRole("link").first().textContent()).toBe("Alex Fixture");
  await page.getByRole("link", { name: copy.columns.name, exact: true }).click();
  await expect(page).toHaveURL(/sort=name&dir=desc/);
  expect(await page.locator("tbody").getByRole("link").first().textContent()).toBe("Sam Fixture");
  await frame(page, "The list, by name, Z to A");
});

test("Supporters not at an event", async ({ page, request, flowDatabase }) => {
  story(
    "Staff want the supporters who weren't at the London March. Except offers the filters that can leave people out.",
  );
  await importLuma(request, BASE);
  await logInWithSupporters(page, flowDatabase);
  await page.goto(`${BASE}/staff/supporters/people`);
  await expect(page.getByText(copy.total(7), { exact: true })).toBeVisible();
  // Its name, and its day said quietly after it.
  const march = `PauseAI London March ${staffDate(new Date("2026-02-14T12:00:00Z"), PAUSEAI_UK_ORGANISATION)}`;
  const menu = await openBubble(page.getByRole("button", { name: staffVocabulary.filters.except }));
  await expect(menu.getByText(staffVocabulary.filters.exceptHeading)).toBeVisible();
  await frame(page, "Except, open");
  story('They choose Event, and type "march" to find it.');
  await openGroup(menu.locator("summary", { hasText: new RegExp(`^${copy.filters.event}$`) }));
  // Its events show once something's typed in its box.
  await menu.getByRole("searchbox", { name: staffVocabulary.filters.narrow }).fill("march");
  await expect(menu.getByRole("link", { name: march, exact: true })).toBeVisible();
  await frame(page, "Except's events, narrowed");
  story("Three supporters weren't at the march: Dee, who declined, and Fay and a host, who never registered.");
  await menu.getByRole("link", { name: march, exact: true }).click();
  await expect(page).toHaveURL(/\/staff\/supporters\/people\?event=%21/);
  // Four guests were approved for it; Dee declined, Fay follows the calendar but never registered, and the
  // protest's host with no name never registered either.
  await expect(page.getByText(copy.total(3), { exact: true })).toBeVisible();
  expect(await page.locator("tbody").getByRole("link").allTextContents()).toEqual(
    expect.arrayContaining(["Dee Clined", "Fay Follower"]),
  );
  await frame(page, "Supporters not at the London March");
  story("The filter's chip has a menu. Only this turns the filter round.");
  // The chip names the event, without its day.
  await openBubble(
    page.getByRole("button", { name: staffVocabulary.filters.notChip(copy.filters.event, "PauseAI London March") }),
  );
  await expect(menu.getByRole("link", { name: staffVocabulary.filters.onlyThis })).toBeVisible();
  await frame(page, "The chip's menu");
  story("Now the list is the four guests approved for the march, with a column for each one's registration.");
  await menu.getByRole("link", { name: staffVocabulary.filters.onlyThis }).click();
  await expect(page.getByText(copy.total(4), { exact: true })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: copy.columns.registrations })).toBeVisible();
  await expect(page.locator("tbody").getByText(copy.detail.registered).first()).toBeVisible();
  await frame(page, "Supporters at the London March");
});

test("Supporters by MP", async ({ page, request, flowDatabase }) => {
  story(
    "Staff look for the supporters in Mo Example's constituency, Manchester Central. The MP filter shows MPs once something's typed in its box.",
  );
  await importLuma(request, BASE);
  await importPoliticians(request, BASE, flowDatabase);
  await logInWithSupporters(page, flowDatabase);
  await page.goto(`${BASE}/staff/supporters/people`);
  await expect(page.getByText(copy.total(7), { exact: true })).toBeVisible();
  const mp = politiciansCopy.politician.roles.commons;
  const mo = staffVocabulary.mpChoice("Mo Example", "Manchester Central");
  const menu = await openBubble(page.getByRole("button", { name: staffVocabulary.filters.add }));
  await openGroup(menu.locator("summary", { hasText: new RegExp(`^${mp}$`) }));
  // The MPs show once something's typed in the box.
  await menu.getByRole("searchbox", { name: staffVocabulary.filters.narrow }).fill("manc");
  await expect(menu.getByRole("link", { name: mo, exact: true })).toBeVisible();
  await frame(page, "The MP filter, narrowed");
  story("Only Jane Fixture's postcode is in Manchester Central. The page's title names the filter.");
  await menu.getByRole("link", { name: mo, exact: true }).click();
  await expect(page).toHaveURL(/\/staff\/supporters\/people\?mp=\d+$/);
  // Jane's postcode is the one in Manchester Central.
  await expect(page.getByText(copy.total(1), { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Jane Fixture" })).toBeVisible();
  await expect(page).toHaveTitle(
    `${staffVocabulary.filters.pageTitle(copy.title, `${mp}: ${mo}`)} - ${staffVocabulary.siteTitle("PauseAI")}`,
  );
  await frame(page, "Mo Example's constituents");
  story(
    "Before anything's typed, the MP filter offers Has any MP: everyone whose postcode finds an MP, as a broadcast that names their MP needs. A column says whose MP each is.",
  );
  await page.goto(`${BASE}/staff/supporters/people`);
  const add = await openBubble(page.getByRole("button", { name: staffVocabulary.filters.add }));
  await openGroup(add.locator("summary", { hasText: new RegExp(`^${mp}$`) }));
  await expect(add.getByRole("link", { name: copy.filters.anyMp, exact: true })).toBeVisible();
  await frame(page, "Has any MP, before anything's typed");
  await add.getByRole("link", { name: copy.filters.anyMp, exact: true }).click();
  await expect(page).toHaveURL(/\/staff\/supporters\/people\?mp=any$/);
  await expect(page.getByRole("columnheader", { name: copy.columns.mp, exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Jane Fixture" })).toBeVisible();
  await frame(page, "Those with an MP, and whose");
  story("Except leaves them out instead: the chip says MP: none.");
  await page.goto(`${BASE}/staff/supporters/people?mp=!any`);
  await expect(page.getByText(`${mp}: ${copy.filters.noMp}`)).toBeVisible();
  await frame(page, "Those with no MP");
});

test("A supporter's page", async ({ page, request, flowDatabase }) => {
  story(
    "Jane Fixture unsubscribes from the Luma calendar's emails, and Luma tells us. Luma tells us twice, and it's recorded once.",
  );
  await importLuma(request, BASE);
  await importPoliticians(request, BASE, flowDatabase);
  // Jane unsubscribed from the calendar's emails, Luma told us, and someone redelivered it.
  expect(
    await postLumaWebhook(request, BASE, "calendar.person.unsubscribed", "jane.fixture@example.com", "msg_1"),
  ).toEqual({
    recorded: true,
  });
  expect(
    await postLumaWebhook(request, BASE, "calendar.person.unsubscribed", "jane.fixture@example.com", "msg_1"),
  ).toEqual({
    recorded: false,
  });
  story(
    "Staff open Jane's page. It says she first came via Luma, and shows her phone number, her MP and that she opted out of the calendar's emails.",
  );
  await logInWithSupporters(page, flowDatabase);
  await page.goto(`${BASE}/staff/supporters/people`);
  const jane = page.getByRole("row").filter({ hasText: "Jane Fixture" });
  await jane.getByRole("link", { name: "Jane Fixture" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Jane Fixture");
  await expect(page.getByText(copy.detail.firstCame.luma)).toBeVisible();
  await expect(page.getByText("07700 900001", { exact: false }).first()).toBeVisible();
  // Her postcode is in Manchester Central, whose MP the politicians sync brought.
  await expect(page.getByRole("link", { name: "Mo Example" })).toBeVisible();
  const reasons = copy.detail.permissions.reasons;
  // Her email and her Luma number in one row, each with its reason, and her email again under Luma's own messages.
  await expect(
    page.getByText(reasons.unsubscribed("16 Oct 2026", copy.detail.permissions.sources.luma), { exact: false }),
  ).toHaveCount(3);
  await frame(page, "Jane's page");
  story("Her history, at the foot of the page, has the opt-out.");
  await openHistory(page);
  const history = page.getByRole("list", { name: copy.detail.activityTitle });
  await expect(history.getByText(copy.detail.kinds["opted-out"], { exact: false }).first()).toBeVisible();
  await frame(page, "Jane's history");

  story("Jane subscribes again. Her page says so, and her history keeps both.");
  // Subscribing again closes the opt-out, and both show in the history.
  expect(
    await postLumaWebhook(request, BASE, "calendar.person.subscribed", "jane.fixture@example.com", "msg_2"),
  ).toEqual({
    recorded: true,
  });
  await reload(page);
  // A contact again, since before Luma's webhook, her email and number alike, and her email under Luma's own messages.
  await expect(page.getByText(reasons.following("20 Sept 2026"), { exact: false })).toHaveCount(3);
  await openHistory(page);
  await expect(history.getByText(copy.detail.kinds.resubscribed, { exact: false })).toBeVisible();
  await frame(page, "Jane's page, subscribed again");

  story(
    "Staff download the supporters as contact cards for WhatsApp. The audit log records the download, but not looking at a supporter's page.",
  );
  // Downloading them, as cards for WhatsApp, is logged; looking isn't.
  const cards = await page.request.get(`${BASE}/staff/supporters/people/download?format=vcf`);
  expect(await cards.text()).toMatch(/^FN:PauseAI \w{4} - Jane Fixture$/m);
  addStaffAccount(flowDatabase, staffEmail(), EVERYTHING);
  await page.goto(`${BASE}/staff/admin/audit-log`);
  await expect(page.getByRole("cell", { name: "download supporters" }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "view supporter" })).toHaveCount(0);
  await frame(page, "The audit log");
});

test("Notes on a supporter", async ({ page, request, flowDatabase }) => {
  story(
    "A colleague wrote a note on Jane Fixture's page last week. Only its writer could change it, and only for a day, so there's no way to edit or delete it here.",
  );
  await importLuma(request, BASE);
  const [jane] = runSql(
    flowDatabase,
    "SELECT supporter_id FROM supporter_links WHERE matched_value = 'jane.fixture@example.com' LIMIT 1",
  );
  // A colleague's note from last week, which only its writer could have changed, and only for a day.
  addRowTo(flowDatabase, "notes", {
    supporter_id: Number(jane),
    body: "Asked about the Manchester group.",
    written_by: "sam.example@pauseai.uk",
    created_at: "2026-10-09T10:00:00Z",
  });
  await logInWithSupporters(page, flowDatabase);
  await page.goto(`${BASE}/staff/supporters/people/${jane}`);
  const card = page.getByRole("region", { name: notesCopy.notes.title });
  const notes = card.getByRole("listitem");
  await expect(notes).toHaveCount(1);
  await expect(card.getByRole("button", { name: notesCopy.notes.edit })).toHaveCount(0);
  await expect(card.getByRole("button", { name: notesCopy.notes.delete })).toHaveCount(0);
  await frame(page, "Jane's page, with a colleague's note");
  story("Staff write a note of their own, with a link in it.");
  await card.getByRole("button", { name: notesCopy.notes.write }).click();
  await card
    .getByRole("textbox", { name: notesCopy.notes.note })
    .fill("Met her at the Leeds stall.\nSlides from her talk: https://example.org/slides/leeds");
  await frame(page, "Writing a note");
  story("Added, the note is at the top, and its link can be followed. Its writer can edit or delete it for a day.");
  await card.getByRole("button", { name: notesCopy.notes.add }).click();
  await expect(notes).toHaveCount(2);
  await expect(card.getByRole("textbox", { name: notesCopy.notes.note })).toHaveCount(0);
  await expect(notes.first().getByRole("link", { name: "https://example.org/slides/leeds" })).toHaveAttribute(
    "href",
    "https://example.org/slides/leeds",
  );
  await frame(page, "The new note");
  story("They edit it.");

  await notes.first().getByRole("button", { name: notesCopy.notes.edit }).click();
  await notes
    .first()
    .getByRole("textbox", { name: notesCopy.notes.note })
    .fill("Met her at the Leeds stall in October.");
  await frame(page, "Editing the note");
  story("Saved, the note is marked as edited.");
  await notes.first().getByRole("button", { name: notesCopy.notes.save }).click();
  await expect(notes.first()).toContainText(`· ${notesCopy.notes.edited}`);
  await expect(notes.first().getByRole("textbox")).toBeHidden();
  await frame(page, "The note, edited");

  story("An admin can't delete the colleague's note from last week, as its day is up. They can delete one from today.");
  addStaffAccount(flowDatabase, staffEmail(), EVERYTHING);
  addRowTo(flowDatabase, "notes", {
    supporter_id: Number(jane),
    body: "Wrong supporter, sorry.",
    written_by: "sam.example@pauseai.uk",
    created_at: sql(`'${FIXTURE_NOW}'::timestamptz - interval '1 hour'`),
  });
  await reload(page);
  const oldNote = notes.filter({ hasText: "Asked about the Manchester group." });
  const newNote = notes.filter({ hasText: "Wrong supporter, sorry." });
  await expect(oldNote.getByRole("button", { name: notesCopy.notes.delete })).toHaveCount(0);
  await expect(newNote.getByRole("button", { name: notesCopy.notes.delete })).toBeVisible();
  await frame(page, "An admin, with Delete on today's note only");
  story("Delete asks to be pressed a second time.");
  await newNote.getByRole("button", { name: notesCopy.notes.delete }).click();
  await frame(page, "Deleting the colleague's note");
  await newNote.getByRole("button", { name: staffVocabulary.deleteItShort }).click();
  await expect(notes).toHaveCount(2);
  await frame(page, "The note, deleted");
  story("The audit log records who added, edited and deleted a note on Jane.");

  await page.goto(`${BASE}/staff/admin/audit-log`);
  for (const action of ["add note", "edit note", "delete note"]) {
    await expect(page.getByRole("cell", { name: action, exact: true })).toBeVisible();
  }
  await frame(page, "The audit log");
});

test("A note of only spaces", async ({ page, request, flowDatabase }) => {
  story(
    "Staff start a note on Jane Fixture's page, but type only spaces. The draft says it needs something written, and stays open.",
  );
  await importLuma(request, BASE);
  const [jane] = runSql(
    flowDatabase,
    "SELECT supporter_id FROM supporter_links WHERE matched_value = 'jane.fixture@example.com' LIMIT 1",
  );
  await logInWithSupporters(page, flowDatabase);
  await page.goto(`${BASE}/staff/supporters/people/${jane}`);
  const card = page.getByRole("region", { name: notesCopy.notes.title });
  await card.getByRole("button", { name: notesCopy.notes.write }).click();
  const draft = card.getByRole("textbox", { name: notesCopy.notes.note });
  await draft.fill("   ");
  await card.getByRole("button", { name: notesCopy.notes.add }).click();
  await expect(card.getByRole("alert")).toHaveText(notesCopy.notes.blank);
  await expect(draft).toHaveAttribute("aria-invalid", "true");
  await frame(page, "A draft of only spaces");

  story("With words in it, the note is added. Editing it down to spaces is refused the same way.");
  await draft.fill("Met her at the Leeds stall.");
  await card.getByRole("button", { name: notesCopy.notes.add }).click();
  await expect(card.getByText("Met her at the Leeds stall.")).toBeVisible();
  await card.getByRole("button", { name: notesCopy.notes.edit }).click();
  await card.getByRole("textbox", { name: notesCopy.notes.note }).fill("  ");
  await card.getByRole("button", { name: notesCopy.notes.save }).click();
  await expect(card.getByRole("alert")).toHaveText(notesCopy.notes.blank);
  await frame(page, "An edit of only spaces");

  story("They cancel, and the note is as it was.");
  await card.getByRole("button", { name: notesCopy.notes.cancel }).click();
  await expect(card.getByText("Met her at the Leeds stall.")).toBeVisible();
});

test("A note a colleague deletes meanwhile", async ({ page, request, flowDatabase }) => {
  story("Staff write a note on Jane Fixture's page, then open it to edit. Before they save, an admin deletes it.");
  await importLuma(request, BASE);
  const [jane] = runSql(
    flowDatabase,
    "SELECT supporter_id FROM supporter_links WHERE matched_value = 'jane.fixture@example.com' LIMIT 1",
  );
  await logInWithSupporters(page, flowDatabase);
  await page.goto(`${BASE}/staff/supporters/people/${jane}`);
  const card = page.getByRole("region", { name: notesCopy.notes.title });
  await card.getByRole("button", { name: notesCopy.notes.write }).click();
  await card.getByRole("textbox", { name: notesCopy.notes.note }).fill("Met her at the Leeds stall.");
  await card.getByRole("button", { name: notesCopy.notes.add }).click();
  await expect(card.getByText("Met her at the Leeds stall.")).toBeVisible();
  await card.getByRole("button", { name: notesCopy.notes.edit }).click();
  await card.getByRole("textbox", { name: notesCopy.notes.note }).fill("Met her at the Leeds stall in October.");
  // The admin's delete, on a page of their own.
  runSql(flowDatabase, "DELETE FROM notes");

  story("Save can't, and the page says why at its top. The card no longer has the note.");
  await card.getByRole("button", { name: notesCopy.notes.save }).click();
  await expect(page.getByRole("alert").filter({ hasText: notesCopy.notes.gone.note })).toBeVisible();
  await expect(card.getByText(notesCopy.notes.none)).toBeVisible();
  await frame(page, "Gone, said at the top");
});

test("Merged by phone number", async ({ page, request, flowDatabase }) => {
  story(
    "A newer Luma guest gives Jane Fixture's mobile number. The next pass over everyone's numbers makes the two one supporter.",
  );
  await importLuma(request, BASE);
  // A newer guest gives Jane's mobile, kept in international format; the next pass over everyone's numbers makes them one.
  const [jane] = runSql(
    flowDatabase,
    "SELECT supporter_id FROM supporter_links WHERE matched_value = 'jane.fixture@example.com' LIMIT 1",
  );
  const [guest, other, email] = runSql(
    flowDatabase,
    `SELECT g.user_id, k.supporter_id, k.matched_value FROM luma_guests g JOIN supporter_links k ON k.luma_user_id = g.user_id
     WHERE k.supporter_id > ${jane} ORDER BY k.supporter_id DESC LIMIT 1`,
  )[0].split("\t");
  runSql(flowDatabase, `UPDATE luma_guests SET phone = '+447700900001' WHERE user_id = '${guest}'`);
  runSql(
    flowDatabase,
    "SELECT count(*) FROM merge_supporters_by_phone(); REFRESH MATERIALIZED VIEW supporters_list_all",
  );
  story("The other supporter's page now goes to Jane's, which has both email addresses.");
  await logInWithSupporters(page, flowDatabase);
  await page.goto(`${BASE}/staff/supporters/people/${other}`);
  await expect(page).toHaveURL(`${BASE}/staff/supporters/people/${jane}`);
  // Both addresses; the name the newest of them gave.
  await expect(page.getByText("jane.fixture@example.com").first()).toBeVisible();
  await expect(page.getByText(email).first()).toBeVisible();
  await frame(page, "The merged supporter's page");
});

test("A letter writer's page", async ({ page, request, flowDatabase }) => {
  story("Jane Smith writes to her MP. Staff find her letter on its campaign's page, and click her name.");
  await importPoliticians(request, BASE, flowDatabase);
  const sender = madeUpAddress("Jane Smith", 41);
  await fakeTurnstile(page);
  await lookUpTestMp(page, BASE, TEST_MPS[0]);
  await fillLetter(page, sender);
  await sendLetter(page, TEST_MPS[0]);

  await logInWithSupporters(page, flowDatabase);
  await page.goto(`${BASE}/staff/supporters/campaigns/${campaigns[0].slug}`);
  await page.getByRole("row").filter({ hasText: "Jane Smith" }).getByRole("link", { name: "Jane Smith" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Jane Smith");
  await expect(page.getByText(`1 ${copy.detail.lettersCounted(1)}`)).toBeVisible();
  await expect(
    page.getByRole("region", { name: copy.detail.lettersTitle }).getByRole("link", { name: "Testy McTestface MP" }),
  ).toBeVisible();
  story(
    "Her page has her letter and, in Everything we hold, the postcode and the first line of her address she gave. A later link to write to her MP fills both in for her.",
  );
  await openEverything(page);
  await expect(page.getByText("ZZ9 9ZZ", { exact: false })).toBeVisible();
  const held = page.getByRole("row").filter({ hasText: copy.detail.addressFirstLine });
  await expect(held).toContainText("1 High Street, Testville");
  await expect(held).toContainText(copy.sources["email-your-mp"]);
  await inView(held);
  await frame(page, "Jane's page");
  story("Letter → opens her letter's page.");

  // The letter's status leads to its page, and back to her.
  await page.getByRole("link", { name: staffVocabulary.theLetter }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    lettersCopy.letters.oneTitle("Jane Smith", "Testy McTestface MP"),
  );
  await frame(page, "Jane's letter");
  story("Her name on the letter's page leads back to her page.");
  await page.getByRole("link", { name: "Jane Smith" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Jane Smith");
});

test("A march sign-up's page", async ({ page, flowDatabase }) => {
  story(
    'Marta signs up for the march on its page, following a link tagged "nl". She gives her phone number, city and postcode, and ticks the box to hear about future campaigns.',
  );
  const email = madeUpAddress("Marta Marcher", 42, "example.org");
  const form = marchSignupCopy.form;
  await page.goto(`${BASE}/demonstrations/march-against-ai-extinction-apr-27?utm_source=nl#register`);
  await page.getByLabel(form.name).fill("Marta Marcher");
  await page.getByLabel(form.email).fill(email);
  await page.getByRole("textbox", { name: new RegExp(`^${form.phone}`) }).fill("07700 900123");
  await page.getByRole("textbox", { name: new RegExp(`^${form.city}`) }).fill("Leeds");
  await page.getByRole("textbox", { name: new RegExp(`^${form.postcode}`) }).fill("ls1 1aa");
  await page.getByLabel(form.consent).check();
  await page.getByRole("button", { name: form.submit, exact: true }).click();
  await expect(page.getByRole("heading", { name: marchSignupCopy.share.title })).toBeVisible();

  story("In the supporters list, Marta has a March sign-up.");
  await logInWithSupporters(page, flowDatabase);
  await page.goto(`${BASE}/staff/supporters/people`);
  const marta = page.getByRole("row").filter({ hasText: "Marta Marcher" });
  await expect(marta).toContainText(copy.badges.march);
  await frame(page, "The supporters list");
  story(
    "Her page has her phone number and, in Everything we hold, her postcode and the box she ticked. Her history has the sign-up, and where she came from.",
  );

  await marta.getByRole("link").first().click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Marta Marcher");
  // Her number, without the country code, a yes for texts about events and, as she ticked the box, Updates.
  await expect(page.getByText("07700 900123", { exact: false }).first()).toBeVisible();
  await openEverything(page);
  await expect(page.getByText("LS1 1AA", { exact: true })).toBeVisible();
  // Her email and number in Updates' row, each with its reason.
  await expect(page.getByText(FORMS["march-2027-04"].yes("16 Oct 2026"), { exact: false })).toHaveCount(2);
  await openHistory(page);
  const history = page.getByRole("list", { name: copy.detail.activityTitle });
  await expect(history.getByText(copy.detail.cameFrom("nl"), { exact: false })).toBeVisible();
  await frame(page, "Marta's page");
});

test("A march sign-up's number, without the box", async ({ page, flowDatabase }) => {
  story(
    "Noor signs up for the march and gives her phone number, which the form asks for for text updates about events. She leaves the box to hear about future campaigns unticked.",
  );
  const form = marchSignupCopy.form;
  await page.goto(`${BASE}/demonstrations/march-against-ai-extinction-apr-27#register`);
  await page.getByLabel(form.name).fill("Noor Number");
  await page.getByLabel(form.email).fill(madeUpAddress("Noor Number", 45, "example.org"));
  const phone = page.getByRole("textbox", { name: new RegExp(`^${form.phone}`) });
  await phone.fill("07700 900145");
  await expect(page.getByText(form.phoneHint)).toBeVisible();
  await expect(page.getByLabel(form.consent)).not.toBeChecked();
  await inView(phone);
  await frame(page, "The form, with her number and the box unticked", { window: true });
  story(
    "On her page, staff see that we may text her number about events, as she gave it for that, and that she isn't on PauseAI UK Updates, as she left the box unticked.",
  );

  await page.getByRole("button", { name: form.submit, exact: true }).click();
  await expect(page.getByRole("heading", { name: marchSignupCopy.share.title })).toBeVisible();
  await logInWithSupporters(page, flowDatabase);
  await page.goto(`${BASE}/staff/supporters/people`);
  await page.getByRole("row").filter({ hasText: "Noor Number" }).getByRole("link").first().click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Noor Number");
  const sources = copy.detail.permissions.sources;
  await expect(
    page.getByText(copy.detail.permissions.reasons["gave-number"]("16 Oct 2026", sources["march-2027-04"]), {
      exact: false,
    }),
  ).toBeVisible();
  // Her email and her number, each a no to Updates for the box left unticked.
  await expect(
    page.getByText(copy.detail.permissions.reasons.declined("16 Oct 2026", sources["march-2027-04"]), {
      exact: false,
    }),
  ).toHaveCount(2);
  await frame(page, "Noor's page");
});

test("A member who wrote to their MP", async ({ page, request, flowDatabase }) => {
  story(
    "Lee writes to their MP. The CiviCRM import finds Lee is a member too, and the two are one supporter, with both a Member and a Wrote to MP activity.",
  );
  await importPoliticians(request, BASE, flowDatabase);
  await fakeTurnstile(page);
  await lookUpTestMp(page, BASE, TEST_MPS[0], "Lee Letter");
  await fillLetter(page, "lee.letter@example.com");
  await sendLetter(page, TEST_MPS[0]);
  await importCivicrm(request, BASE);
  await logInWithSupporters(page, flowDatabase);
  await page.goto(`${BASE}/staff/supporters/people`);
  // The only member who wrote to their MP.
  const lee = page.getByRole("row").filter({ hasText: copy.badges.member }).filter({ hasText: copy.badges.letter });
  await expect(lee).toContainText(copy.badges.member);
  await expect(lee).toContainText(copy.badges.letter);
  await frame(page, "The supporters list");
  story(
    "Lee's page has the name from the letter, the newest, and says Lee first came as a member, so we can email them updates though they left the letter's box unticked. The history has the joining and the letter.",
  );

  await lee.getByRole("link").first().click();
  await expect(page).toHaveURL(/\/staff\/supporters\/people\/\d+$/);
  // The letter's sender's name, as the newest; how they first came, as a member.
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Lee Letter");
  await expect(page.getByText(copy.detail.firstCame.civicrm)).toBeVisible();
  await expect(page.getByText("29 Nov 2025", { exact: false }).first()).toBeVisible();
  // Left the box on their letter unticked, but a member is on Updates.
  await expect(page.getByText(said("member", "civicrm"), { exact: false })).toHaveCount(1);
  await openHistory(page);
  const history = page.getByRole("list", { name: copy.detail.activityTitle });
  await expect(history.getByText(copy.detail.kinds["member-joined"], { exact: false })).toBeVisible();
  await expect(history.getByText(copy.detail.kinds.letter, { exact: false })).toBeVisible();
  await frame(page, "Lee's page");
});

test("Supporters by subscription", async ({ page, request, flowDatabase }) => {
  story(
    "Jane Fixture has unsubscribed from the Luma calendar's emails. The supporters list has a Consent column: the lists each supporter is on.",
  );
  await importLuma(request, BASE);
  // Jane unsubscribed from the calendar's emails, and Luma told us.
  await postLumaWebhook(request, BASE, "calendar.person.unsubscribed", "jane.fixture@example.com", "msg_1");
  await importCivicrm(request, BASE);
  await logInWithSupporters(page, flowDatabase);
  await page.goto(`${BASE}/staff/supporters/people`);
  await expect(page.getByRole("columnheader", { name: copy.columns.subscriptions })).toBeVisible();
  await frame(page, "The supporters list");
  story("Staff filter to those they can email Updates. Jane is there, as a member.");

  // Consent has its own button, as it's what lets a message go.
  const { lists } = copy.filters;
  const consent = await openBubble(page.getByRole("button", { name: copy.columns.subscriptions, exact: true }));
  await consent.getByRole("link", { name: lists.updates, exact: true }).first().click();
  await expect(page).toHaveURL(/contact=email%3Anewsletter%3Ayes(&|$)/);
  await expect(page.getByRole("row").filter({ hasText: "Jane Fixture" })).toBeVisible();
  await frame(page, "Those who can be emailed Updates");
  story(
    "They change it to Updates + Luma, which adds everyone on our Luma calendar. Each chip picks one list, so there's no + Add.",
  );

  // Another list from the chip: including Luma, the second of email's three.
  const chip = `${copy.filters.wayChips.email}: ${lists.updates}`;
  const menu = await openBubble(page.getByRole("button", { name: chip }));
  await expect(menu.getByRole("button", { name: staffVocabulary.filters.addChoice })).toHaveCount(0);
  await menu.getByRole("link", { name: lists["updates-luma"], exact: true }).first().click();
  await expect(page).toHaveURL(/contact=email%3Anewsletter%3Ayes(\+|%20)email%3Aevents%3Ayes/);
  await expect(page.getByRole("row").filter({ hasText: "Jane Fixture" })).toBeVisible();
  await frame(page, "Including Luma");
  story("Except leaves out the volunteers, so they see who gets Updates but isn't a volunteer, to ask them to be one.");
  const except = await openBubble(page.getByRole("button", { name: staffVocabulary.filters.except }));
  await openGroup(except.locator("summary", { hasText: new RegExp(`^${copy.columns.subscriptions}$`) }));
  // From the keyboard: on a phone the next group's heading, held at the menu's foot, sits over it.
  await except.getByRole("link", { name: lists.volunteering }).first().focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/contact=%21email%3Avolunteering%3Ayes/);
  await expect(
    page.getByRole("button", {
      name: staffVocabulary.filters.notChip(copy.filters.wayChips.email, lists.volunteering),
    }),
  ).toBeVisible();
  await frame(page, "Updates, but not volunteers");
});

test("What the lists mean", async ({ page, flowDatabase }) => {
  story("In the Consent menu, a ? beside each list says what it means and who's on it.");
  await logInWithSupporters(page, flowDatabase);
  await page.goto(`${BASE}/staff/supporters/people`);
  const consent = await openBubble(page.getByRole("button", { name: copy.columns.subscriptions, exact: true }));
  const bubble = await openBubble(
    consent.getByRole("button", { name: copy.detail.permissions.listHelp(copy.filters.lists["updates-luma"]) }).first(),
  );
  // The bubble open, of the list's two in the menu, by email and by text.
  await expect(
    bubble.getByText(copy.detail.permissions.details["updates-luma"].about).filter({ visible: true }),
  ).toBeVisible();
  await frame(page, "What the lists mean");
});

test("A member who never opted in", async ({ page, request, flowDatabase }) => {
  story(
    "Owen joined as a member without ticking Keep me informed. Joining the UK chapter is a yes to Updates, so their page says we can email them.",
  );
  await importCivicrm(request, BASE);
  await logInWithSupporters(page, flowDatabase);
  await page.goto(`${BASE}/staff/supporters/people`);
  await page.getByRole("link", { name: "Owen Member" }).click();
  // On Updates, a member.
  await expect(page.getByText(said("member", "civicrm"), { exact: false })).toHaveCount(1);
  await expect(page.getByText(copy.detail.permissions.answers.email.yes).first()).toBeVisible();
  await openHistory(page);
  await expect(page.getByText(copy.detail.intents.act_now)).toBeVisible();
  await frame(page, "Owen's page");
});

test("A member with No bulk emails", async ({ page, request, flowDatabase }) => {
  story(
    "Rhea is a member, but has set No bulk emails in CiviCRM, so their page says we won't email them about anything. The ? by a list says what it is.",
  );
  await importCivicrm(request, BASE);
  await logInWithSupporters(page, flowDatabase);
  await page.goto(`${BASE}/staff/supporters/people`);
  await page.getByRole("link", { name: "Rhea Member" }).click();
  await expect(page.getByText(said("no-bulk-email", "civicrm"), { exact: false }).first()).toBeVisible();
  await openBubble(page.getByRole("button", { name: copy.detail.permissions.why }).first());
  await expect(page.getByText(copy.detail.permissions.details.updates.about)).toBeVisible();
  await frame(page, "Rhea's page");
});

test("Their contact preferences, from their page", async ({ page, request, flowDatabase }) => {
  story(
    "In a fixture build, a supporter's page has a link per address at the foot of Can we contact them?, which opens the contact preferences page as one of our emails' links would, to see what they'd see.",
  );
  await importCivicrm(request, BASE);
  await logInWithSupporters(page, flowDatabase);
  await page.goto(`${BASE}/staff/supporters/people`);
  await page.getByRole("link", { name: "Tom Seed" }).click();
  const dev = page.getByRole("region", { name: supportersCopy.devPreferences.title });
  await inView(dev);
  await frame(page, "A link for each address", { window: true });
  await dev.getByRole("link", { name: supportersCopy.devPreferences.preferences("tom.seed@example.com") }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(emailSettingsCopy.settings.title);
  await frame(page, "Tom's contact preferences");
});

test("A member who unsubscribed in CiviCRM", async ({ page, request, flowDatabase }) => {
  story(
    "Kit unsubscribed from the newsletter in CiviCRM, and the hourly pull from CiviCRM brought it here as a stop, off both Updates lists. They're still on the volunteer list there, so we may email them about volunteering.",
  );
  await importCivicrm(request, BASE);
  await logInWithSupporters(page, flowDatabase);
  await page.goto(`${BASE}/staff/supporters/people`);
  await page.getByRole("link", { name: "Kit Member" }).click();
  await expect(page.getByText(said("unsubscribed", "civicrm"), { exact: false })).toHaveCount(1);
  await expect(page.getByText(said("subscribed", "civicrm", "volunteering"), { exact: false })).toBeVisible();
  await frame(page, "Kit's page");
});

test("Erasing a supporter", async ({ page, request, flowDatabase }) => {
  story("Sam Fixture asks to be erased. The button is at the end of Everything we hold, on Sam's page.");
  await importLuma(request, BASE);
  await logInWithSupporters(page, flowDatabase);
  await page.goto(`${BASE}/staff/supporters/people`);
  await page.getByRole("link", { name: "Sam Fixture" }).click();
  await openEverything(page);
  const eraseLink = page.getByRole("link", { name: erasureCopy.erase.title });
  await inView(eraseLink);
  await frame(page, "The end of Sam's page");
  story("The erase page's button can't be pressed yet.");
  await eraseLink.click();
  await expect(page).toHaveURL(/\/staff\/supporters\/people\/\d+\/erase$/);
  await expect(page.getByRole("button", { name: erasureCopy.erase.button })).toBeDisabled();
  await frame(page, "The erase page");
  story(
    "Staff tick the box and press Erase with only spaces for the request's reference. The form says what it needs, and stays as it was, the box still ticked.",
  );
  const reference = page.getByRole("textbox", { name: erasureCopy.erase.referenceLabel });
  const sure = page.getByRole("checkbox", { name: erasureCopy.erase.confirm });
  await reference.fill("   ");
  await sure.check();
  await page.getByRole("button", { name: erasureCopy.erase.button }).click();
  await expect(page.getByRole("alert").filter({ hasText: erasureCopy.erase.refused.blank })).toBeVisible();
  await expect(reference).toHaveAttribute("aria-invalid", "true");
  await expect(sure).toBeChecked();
  await frame(page, "No reference given");
  story("They give the reference and erase Sam. The supporters list says it's done.");

  await reference.fill("Request of 16 Oct 2026");
  await page.getByRole("button", { name: erasureCopy.erase.button }).click();
  await expect(page).toHaveURL(`${BASE}/staff/supporters/people?erased=1`);
  await expect(page.getByRole("status")).toHaveText(erasureCopy.erase.done);
  await expect(page.getByRole("link", { name: "Sam Fixture" })).toHaveCount(0);
  await expect(page.getByText(copy.total(6), { exact: true })).toBeVisible();
  await frame(page, "The supporters list, without Sam");

  story(
    "The next Luma import reads every guest list again, and leaves Sam out. The audit log has the erasure, by its reference.",
  );
  // The next import, reading every guest list and host again, leaves Sam out.
  runSql(flowDatabase, "UPDATE luma_events SET guests_synced_at = NULL, hosts_synced_at = NULL");
  await importLuma(request, BASE);
  await reload(page);
  await expect(page.getByRole("link", { name: "Sam Fixture" })).toHaveCount(0);

  addStaffAccount(flowDatabase, staffEmail(), EVERYTHING);
  await page.goto(`${BASE}/staff/admin/audit-log`);
  await expect(page.getByRole("cell", { name: "erase supporter" })).toBeVisible();
  // In the entry's details; its JSON, behind its button, has it too.
  await expect(page.getByText("Request of 16 Oct 2026").filter({ visible: true })).toBeVisible();
  await frame(page, "The audit log");
});

test("Erasing a member", async ({ page, request, flowDatabase }) => {
  story("Staff erase Mara, a member. The next CiviCRM import leaves Mara out.");
  await importCivicrm(request, BASE);
  await logInWithSupporters(page, flowDatabase);
  await page.goto(`${BASE}/staff/supporters/people`);
  await page.getByRole("link", { name: "Mara Member" }).click();
  await openEverything(page);
  await page.getByRole("link", { name: erasureCopy.erase.title }).click();
  await page.getByRole("textbox", { name: erasureCopy.erase.referenceLabel }).fill("Request of 16 Oct 2026");
  await page.getByRole("checkbox", { name: erasureCopy.erase.confirm }).check();
  await page.getByRole("button", { name: erasureCopy.erase.button }).click();
  await expect(page.getByRole("status")).toHaveText(erasureCopy.erase.done);
  await expect(page.getByRole("link", { name: "Mara Member" })).toHaveCount(0);

  await importCivicrm(request, BASE);
  await reload(page);
  await expect(page.getByText(copy.total(10), { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Mara Member" })).toHaveCount(0);
  await frame(page, "The supporters list, after the CiviCRM import");
});

test("A supporter a colleague erases meanwhile", async ({ page, request, flowDatabase }) => {
  story("Staff open the erase page for Sam Fixture. Before they press Erase, a colleague erases Sam.");
  await importLuma(request, BASE);
  await logInWithSupporters(page, flowDatabase);
  await page.goto(`${BASE}/staff/supporters/people`);
  await page.getByRole("link", { name: "Sam Fixture" }).click();
  await openEverything(page);
  await page.getByRole("link", { name: erasureCopy.erase.title }).click();
  await expect(page).toHaveURL(/\/staff\/supporters\/people\/\d+\/erase$/);
  const sam = Number(/people\/(\d+)\/erase$/.exec(page.url())![1]);
  await page.getByRole("textbox", { name: erasureCopy.erase.referenceLabel }).fill("Request of 16 Oct 2026");
  await page.getByRole("checkbox", { name: erasureCopy.erase.confirm }).check();
  // The colleague's erasure, on a page of their own.
  runSql(flowDatabase, `DELETE FROM supporters WHERE id = ${sam}`);

  story("Erase can't, and the page says why at its top.");
  await page.getByRole("button", { name: erasureCopy.erase.button }).click();
  await expect(page.getByRole("alert").filter({ hasText: erasureCopy.erase.refused.gone })).toBeVisible();
  await frame(page, "Erased already, said at the top");

  story(
    "The same happens to a note being written about Jane Fixture when a colleague erases her. It isn't added, and her page says why.",
  );
  const [jane] = runSql(
    flowDatabase,
    "SELECT supporter_id FROM supporter_links WHERE matched_value = 'jane.fixture@example.com' LIMIT 1",
  );
  await page.goto(`${BASE}/staff/supporters/people/${jane}`);
  const card = page.getByRole("region", { name: notesCopy.notes.title });
  await card.getByRole("button", { name: notesCopy.notes.write }).click();
  await card.getByRole("textbox", { name: notesCopy.notes.note }).fill("Met her at the Leeds stall.");
  runSql(flowDatabase, `DELETE FROM supporters WHERE id = ${jane}`);
  await card.getByRole("button", { name: notesCopy.notes.add }).click();
  await expect(page.getByRole("alert").filter({ hasText: notesCopy.notes.gone.supporter })).toBeVisible();
  await frame(page, "The note isn't added");
});

test("A hold in CiviCRM", async ({ page, request, flowDatabase }) => {
  story(
    "CiviCRM has Casey's address on hold, as its emails to it bounced. The CiviCRM import blocks it here too, and it's listed in Blocked addresses.",
  );
  await importCivicrm(request, BASE);
  await logInWithSupporters(page, flowDatabase);
  await page.goto(`${BASE}/staff/supporters/blocked-addresses`);
  const row = page.getByRole("table").first().getByRole("row").filter({ hasText: "casey.chapter@example.com" });
  await expect(row).toContainText(emailCopy.emails.kinds.hold);
  await frame(page, "Blocked addresses");
  story("Staff lift it, with a note. Only a new hold in CiviCRM blocks it again.");
  await openBubble(row.getByRole("button", { name: emailCopy.emails.unblockOpen }));
  await row.getByLabel(emailCopy.emails.note).fill("Global say the address works again");
  await row.getByRole("button", { name: emailCopy.emails.unblock, exact: true }).click();
  await expect(page.getByText(emailCopy.emails.noBlocks)).toBeVisible();
  await frame(page, "Blocked addresses, empty");
});

test("Recording an opt-out told to staff", async ({ page, request, flowDatabase }) => {
  story(
    "Jane tells someone at a stall she'd rather not hear about volunteering any more. Under her consents, staff record it, with how she told them; only Jane can opt back in.",
  );
  await importCivicrm(request, BASE);
  await logInWithSupporters(page, flowDatabase);
  const [jane] = runSql(
    flowDatabase,
    "SELECT supporter_id FROM supporter_links WHERE matched_value = 'jane.fixture@example.com'",
  );
  await page.goto(`${BASE}/staff/supporters/people/${jane}`);
  const words = copy.detail.permissions.recordOptOut;
  await page.getByRole("button", { name: words.open }).click();
  // The box near the window's top, so its menu opens below it, as it does wherever it fits.
  await inView(page.getByRole("button", { name: `${words.what}: ${words.choose}` }), { at: "start", below: 80 });
  await page.getByRole("button", { name: `${words.what}: ${words.choose}` }).click();
  await expect(
    page.getByRole("button", { name: `${copy.filters.lists.volunteering}, ${copy.filters.ways.email}` }),
  ).toBeVisible();
  await frame(page, "What they opted out of: each list, by each way", { window: true });
  await page.getByRole("button", { name: `${copy.filters.lists.volunteering}, ${copy.filters.ways.email}` }).click();
  await page.getByRole("textbox", { name: words.how }).fill("Asked at the Leeds stall");
  await inView(page.getByRole("button", { name: words.record }));
  await frame(page, "The form, filled in", { window: true });
  await page.getByRole("button", { name: words.record }).click();
  await expect(page.getByRole("button", { name: words.open })).toBeVisible();
  await expect(page.getByText(said("unsubscribed", "staff"), { exact: false })).toBeVisible();
  await inView(page.getByRole("heading", { name: copy.detail.listsTitle }));
  await frame(page, "Her consents, volunteering by email off", { window: true });
});

test("Stops of everything, in a supporter's history", async ({ page, request, flowDatabase }) => {
  story(
    "Sasha pressed Stop everything on her contact preferences page: no bulk email to her address, and no texts or calls to her number. Later PauseAI Global's check before a broadcast said never to email her at all. Her history names each stop.",
  );
  await importCivicrm(request, BASE);
  const address = "sasha.chapter@example.com";
  const number = "+447700900987";
  const at = sql(`'${FIXTURE_NOW}'::timestamptz - interval '1 day'`);
  // As Stop everything leaves them, then as the check before a broadcast does.
  addRowTo(flowDatabase, "opt_outs", {
    address,
    list: "bulk",
    source: "preferences",
    source_ref: `preferences stop-all flow email bulk ${address}`,
    unsubscribed_at: at,
  });
  for (const way of ["text", "call"] as const) {
    addRowTo(flowDatabase, "opt_outs", {
      address: number,
      list: "all",
      way,
      source: "preferences",
      source_ref: `preferences stop-all flow ${way} all ${number}`,
      unsubscribed_at: at,
    });
  }
  addRowTo(flowDatabase, "opt_outs", {
    address,
    list: "all",
    source: "civicrm-check",
    source_ref: "check flow",
    unsubscribed_at: sql(`'${FIXTURE_NOW}'::timestamptz - interval '1 hour'`),
  });
  await logInWithSupporters(page, flowDatabase);
  const [sasha] = runSql(flowDatabase, `SELECT supporter_id FROM supporter_links WHERE matched_value = '${address}'`);
  await page.goto(`${BASE}/staff/supporters/people/${sasha}`);
  await openHistory(page);
  const history = page.getByRole("list", { name: copy.detail.activityTitle });
  const lists = supportersCopy.optOutLists;
  await expect(history.getByText(lists.bulk.email, { exact: false })).toBeVisible();
  await expect(history.getByText(lists.all.phone, { exact: false }).first()).toBeVisible();
  await expect(history.getByText(lists.all.email, { exact: false })).toBeVisible();
  await inView(history);
  await frame(page, "Sasha's history: every bulk email, all email, and every text or call to her number", {
    window: true,
  });
});

test("Taking someone only Luma reaches off our emails", async ({ page, request, flowDatabase }) => {
  story(
    "Alex is on our Luma calendar and nothing else, so only Updates + Luma goes to them. Alex tells staff they'd like no more of our emails, but to stay on the calendar.",
  );
  await importLuma(request, BASE);
  await logInWithSupporters(page, flowDatabase);
  const [alex] = runSql(
    flowDatabase,
    "SELECT supporter_id FROM supporter_links WHERE matched_value = 'alex.fixture@example.com'",
  );
  await page.goto(`${BASE}/staff/supporters/people/${alex}`);
  const { luma, recordOptOut: words } = copy.detail.permissions;
  const { lists, ways } = copy.filters;
  const consents = page.getByRole("region", { name: copy.detail.listsTitle });
  /** Opens Unsubscribe them and its menu, the box near the window's top so the menu opens below it. */
  const openChoices = async () => {
    await page.getByRole("button", { name: words.open }).click();
    const box = page.getByRole("button", { name: `${words.what}: ${words.choose}` });
    await inView(box, { at: "start", below: 80 });
    await box.click();
  };
  const record = async (choice: string) => {
    await page.getByRole("button", { name: choice }).click();
    await page.getByRole("textbox", { name: words.how }).fill("Asked by email to events@");
    await page.getByRole("button", { name: words.record }).click();
    await expect(page.getByRole("button", { name: words.record })).toHaveCount(0);
  };
  await expect(consents.getByText(luma.on, { exact: true })).toBeVisible();
  await inView(consents);
  await frame(page, "Alex's consents: on the Luma calendar, and nothing else", { window: true });
  story(
    "Unsubscribe them offers Updates, which stops our emails and leaves Alex on the calendar, as well as Luma's own messages and every bulk email, which would each take them off it.",
  );
  await openChoices();
  await expect(page.getByRole("button", { name: `${lists.updates}, ${ways.email}` })).toBeVisible();
  await frame(page, "What Alex can be opted out of", { window: true });
  await record(`${lists.updates}, ${ways.email}`);
  await expect(consents.getByText(said("unsubscribed", "staff"), { exact: false })).toBeVisible();
  await expect(consents.getByText(luma.on, { exact: true })).toBeVisible();
  await inView(consents);
  await frame(page, "Off our emails, still on the Luma calendar", { window: true });
  story("Later Alex asks to come off the calendar too. Luma's own messages are what's left to opt out of.");
  await openChoices();
  await record(`${luma.name}, ${ways.email}`);
  // Luma's row stays, to say the address came off the calendar, and how.
  await expect(consents.getByText(luma.on, { exact: true })).toHaveCount(0);
  await expect(consents.getByText(luma.off, { exact: true })).toBeVisible();
  await expect(consents.getByText(said("unsubscribed", "staff"), { exact: false })).toHaveCount(2);
  await inView(consents);
  await frame(page, "Off the Luma calendar too", { window: true });
});

/** A supporter's Luma messages row, under their consents: each address that joined the calendar, on it or off. */
const lumaRow = (page: Page) =>
  page
    .getByRole("region", { name: copy.detail.listsTitle })
    .getByRole("listitem")
    .filter({ hasText: copy.detail.permissions.luma.name });

test("No bulk emails in CiviCRM takes them off the Luma calendar", async ({ page, request, flowDatabase }) => {
  story(
    "Rhea follows our Luma calendar, so Luma sends them our invitations. Then Rhea sets No bulk emails with PauseAI Global, which the CiviCRM import brings us.",
  );
  await followLuma(request, flowDatabase, {
    email: "rhea.member@example.com",
    name: "Rhea Member",
    since: "2026-09-20T09:00:00Z",
  });
  await importCivicrm(request, BASE);
  story("The Luma import's next pass over the calendar takes Rhea off it, so Luma sends them nothing more of ours.");
  await importLuma(request, BASE);
  await logInWithSupporters(page, flowDatabase);
  await page.goto(`${BASE}/staff/supporters/people`);
  await page.getByRole("link", { name: "Rhea Member" }).click();
  story("Rhea's page says Luma messages are off, and that CiviCRM's No bulk emails stopped them.");
  await expect(lumaRow(page).getByText(copy.detail.permissions.luma.off, { exact: true })).toBeVisible();
  await expect(lumaRow(page).getByText(said("no-bulk-email", "civicrm"), { exact: false })).toBeVisible();
  await inView(page.getByRole("region", { name: copy.detail.listsTitle }));
  await frame(page, "Rhea's consents: off the Luma calendar, by CiviCRM", { window: true });
});

test("Marking an email as spam takes them off the Luma calendar", async ({ page, request, flowDatabase }) => {
  story(
    "Alex is on our Luma calendar and nothing else. Alex marks one of our emails as spam, which Postmark tells us.",
  );
  await importLuma(request, BASE);
  await postComplaint(request, "alex.fixture@example.com");
  await logInWithSupporters(page, flowDatabase);
  const [alex] = runSql(
    flowDatabase,
    "SELECT supporter_id FROM supporter_links WHERE matched_value = 'alex.fixture@example.com'",
  );
  await page.goto(`${BASE}/staff/supporters/people/${alex}`);
  story(
    "That stops every bulk email to Alex, and takes them off the calendar too, as pressing Stop everything on the contact preferences page would. Alex's page says so.",
  );
  await expect(lumaRow(page).getByText(copy.detail.permissions.luma.off, { exact: true })).toBeVisible();
  await expect(lumaRow(page).getByText(said("no-bulk-email", "postmark-complaint"), { exact: false })).toBeVisible();
  await inView(page.getByRole("region", { name: copy.detail.listsTitle }));
  await frame(page, "Alex's consents: off the Luma calendar, by the complaint", { window: true });
});
