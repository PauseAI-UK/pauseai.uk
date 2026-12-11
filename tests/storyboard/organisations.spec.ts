import { TREATY_ORGANISATION } from "@/lib/organisations";
import { importPath } from "@/lib/import-runs";
import { importRunsCopy } from "@/lib/import-runs-copy";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import { supportersCopy as supportersWords } from "@/lib/supporters/copy";
import { addStaffAccount, logInAsStaff, staffEmail, WITH_SUPPORTERS } from "./login-steps";
import { addStaffAccountAt, addSupportersAt, visitAs } from "./organisation-steps";
import { importLuma } from "./supporter-steps";
import { BASE, expect, expectConsole, frame, story, test } from "./fixtures";
import type { Section } from "./report/frames";
import { accountsCopy } from "@/app/(staff)/staff/_components/accounts/copy";
import { notesCopy } from "@/app/(staff)/staff/_components/notes/copy";
import { shellCopy } from "@/app/(staff)/staff/_components/shell/copy";
import { supportersCopy } from "@/app/(staff)/staff/_components/supporters/copy";

export const section: Section = { name: "Organisations", part: "Staff pages", order: 145 };

// A second organisation's staff pages, AI Treaty Now's, at its own address:
// its look, the parts it has, and its supporters, apart from PauseAI UK's.
// Each flow on its own database.

const treaty = TREATY_ORGANISATION;
const copy = supportersCopy.supporters;

test("AI Treaty Now's staff pages", async ({ page, flowDatabase }) => {
  story(
    "AI Treaty Now's staff pages are at its own address, in its blue, under its logo. Someone who opens Supporters and Admin there logs in.",
  );
  addStaffAccountAt(flowDatabase, treaty, staffEmail(), ["supporters", "admin"]);
  await visitAs(page, treaty);
  await logInAsStaff(page, BASE, staffEmail(), "/staff");
  const nav = page.getByRole("navigation", { name: staffVocabulary.siteTitle(treaty.name) });
  await expect(nav.getByRole("img", { name: treaty.name })).toBeVisible();
  await expect(page).toHaveTitle(new RegExp(`${staffVocabulary.siteTitle(treaty.name)}$`));
  // No cookie banner, as its country asks for none.
  await expect(page.getByRole("dialog", { name: "Cookie consent" })).toHaveCount(0);
  await frame(page, "Its dashboard");

  story("Its scheduled jobs are its own: only the tidying runs for it, and none of PauseAI UK's imports or sending.");
  await page.goto(`${BASE}/staff/admin/scheduled-jobs`);
  await expect(page.getByRole("link", { name: importRunsCopy.jobTitles["tidy-logs"] })).toBeVisible();
  await expect(page.getByRole("link", { name: importRunsCopy.jobTitles["send-mailings"] })).toHaveCount(0);
  await expect(page.getByRole("link", { name: importRunsCopy.jobTitles["import-civicrm"] })).toHaveCount(0);
  await frame(page, "Its scheduled jobs");

  story("Its staff accounts are its own: who works there, and who else can log in.");
  await page.goto(`${BASE}/staff/admin/accounts`);
  // In the table, as the sidebar has their address too.
  await expect(page.getByRole("table").getByRole("link", { name: staffEmail() })).toBeVisible();
  await expect(page.getByText(accountsCopy.accounts.everyone(treaty.staffDomains))).toBeVisible();
  await frame(page, "Its staff accounts");

  story("An admin there ticks what each person opens, of those parts alone.");
  await page.goto(`${BASE}/staff/admin/accounts/${encodeURIComponent(staffEmail())}`);
  const ticks = page.getByRole("region", { name: accountsCopy.account.permissionsTitle });
  // The section's tick, then its one part's, which has the section's name.
  await expect(ticks.getByRole("checkbox", { name: shellCopy.nav.sections.supporters })).toHaveCount(2);
  await expect(ticks.getByRole("checkbox", { name: shellCopy.nav.sections.supporters }).first()).toBeChecked();
  await expect(ticks.getByRole("checkbox", { name: shellCopy.nav.sections.politicians })).toHaveCount(0);
  await expect(ticks.getByRole("checkbox", { name: shellCopy.nav.parts["supporters/broadcasts"] })).toHaveCount(0);
  await frame(page, "A person's page, with its parts to tick");

  story("A job that isn't its own, or a part it hasn't got, such as Broadcasts, is no page at its address.");
  // The browser logs each page's own 404 status as a failed load.
  expectConsole(/404 \(Not Found\)/);
  expect((await page.goto(`${BASE}${importPath("send-mailings")}`))?.status()).toBe(404);
  expect((await page.goto(`${BASE}/staff/supporters/broadcasts`))?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(shellCopy.notFound.title);
  await frame(page, "Broadcasts, which it hasn't got");
});

test("AI Treaty Now's sidebar", { tag: "@desktop-only" }, async ({ page, flowDatabase }) => {
  story("AI Treaty Now's sidebar has only the parts it has, for someone who opens Supporters and Admin there.");
  addStaffAccountAt(flowDatabase, treaty, staffEmail(), ["supporters", "admin"]);
  await visitAs(page, treaty);
  await logInAsStaff(page, BASE, staffEmail(), "/staff/supporters/people");
  const nav = page.getByRole("navigation", { name: staffVocabulary.siteTitle(treaty.name) });
  const parts = ["supporters/people", "admin/scheduled-jobs", "admin/accounts"] as const;
  for (const part of parts) await expect(nav.getByRole("link", { name: shellCopy.nav.parts[part] })).toBeVisible();
  await expect(nav.getByRole("link", { name: shellCopy.nav.parts["supporters/broadcasts"] })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: shellCopy.nav.parts["politicians/people"] })).toHaveCount(0);
  await frame(page, "Its supporters, with its sidebar");

  story("Folded, the sidebar shows its mark in place of its logo.");
  await nav.getByRole("button", { name: shellCopy.nav.fold }).click();
  await expect(nav.getByRole("button", { name: shellCopy.nav.unfold })).toBeVisible();
  await frame(page, "The sidebar folded");
});

test("Each organisation's supporters are its own", async ({ page, request, flowDatabase }) => {
  story(
    "Jane Fixture has come to PauseAI UK's events, and is on AI Treaty Now's list. Each keeps her as its own supporter. Someone who works at both opens her page at PauseAI UK and writes a note.",
  );
  await importLuma(request, BASE);
  addSupportersAt(flowDatabase, treaty, [
    { first: "Jane", last: "Fixture", email: "jane.fixture@example.com" },
    { first: "Dana", last: "Treaty", email: "dana.treaty@example.com" },
  ]);
  addStaffAccount(flowDatabase, staffEmail(), WITH_SUPPORTERS);
  addStaffAccountAt(flowDatabase, treaty, staffEmail(), ["supporters"]);
  await logInAsStaff(page, BASE, staffEmail(), "/staff/supporters/people");
  await expect(page.getByRole("link", { name: "Alex Fixture" })).toBeVisible();
  await page.getByRole("link", { name: "Jane Fixture" }).click();
  const notes = page.getByRole("region", { name: notesCopy.notes.title });
  await notes.getByRole("button", { name: notesCopy.notes.write }).click();
  await notes.getByRole("textbox", { name: notesCopy.notes.note }).fill("Met her at the Leeds stall.");
  await notes.getByRole("button", { name: notesCopy.notes.add }).click();
  await expect(notes.getByRole("listitem")).toHaveCount(1);
  await frame(page, "Jane's page at PauseAI UK, with the note");

  story("They log in at AI Treaty Now's address too, and see its supporters alone: nobody who is only PauseAI UK's.");
  await visitAs(page, treaty);
  await logInAsStaff(page, BASE, staffEmail(), "/staff/supporters/people");
  await expect(page.getByRole("link", { name: "Jane Fixture" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Dana Treaty" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Alex Fixture" })).toHaveCount(0);
  await frame(page, "AI Treaty Now's supporters");

  story("Its Jane is another supporter, with nothing of PauseAI UK's: no note, and none of its events.");
  await page.getByRole("link", { name: "Jane Fixture" }).click();
  await expect(page.getByRole("region", { name: notesCopy.notes.title }).getByRole("listitem")).toHaveCount(0);
  await expect(page.getByText("Met her at the Leeds stall.")).toHaveCount(0);
  await frame(page, "Jane's page at AI Treaty Now");

  story("A search there for someone only PauseAI UK knows finds nobody.");
  await page.goto(`${BASE}/staff/supporters/people`);
  await page.getByRole("searchbox", { name: copy.filters.search }).fill("alex.fixture@example.com");
  await page.getByRole("button", { name: staffVocabulary.search }).click();
  await expect(page.getByText(supportersWords.supporters.total(0))).toBeVisible();
  await frame(page, "Nobody found");
});
