import { staffHref } from "@/lib/staff-links";
import { partWords, unmarked } from "@/lib/marked";
import { lumaCalendarOf, regionsOf, ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { eventsCopy } from "@/app/(staff)/staff/_components/events/copy";
import { importPath } from "@/lib/import-runs";
import { importRunsCopy } from "@/lib/import-runs-copy";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import { addStaffAccount, logInAsStaff, staffEmail, WITH_SUPPORTERS } from "./login-steps";
import { addLumaKeyAt, addPostalCodesAt, addStaffAccountAt, addSupportersAt } from "./organisation-steps";
import { addToLuma } from "@/lib/server/fixtures/flow-luma";
import { lumaEvent, lumaGuest } from "../luma-calendar";
import { LUMA_DIR } from "../checkout.mjs";
import { addFilter } from "./list-steps";
import { importLuma } from "./supporter-steps";
import { addressOf, BASE, expect, expectConsole, frame, story, test } from "./fixtures";
import { openBubble, openGroup } from "./settle";
import type { Section } from "./report/frames";
import { addRowsTo } from "./rows";
import { accountsCopy } from "@/app/(staff)/staff/_components/accounts/copy";
import { jobsCopy } from "@/app/(staff)/staff/_components/jobs/copy";
import { notesCopy } from "@/app/(staff)/staff/_components/notes/copy";
import { shellCopy } from "@/app/(staff)/staff/_components/shell/copy";
import { supportersCopy } from "@/app/(staff)/staff/_components/supporters/copy";

export const section: Section = { name: "Organisations", part: "Staff pages", order: 145 };

// A second organisation's staff pages, March to Freeze AI's, at its own address:
// its look, the parts it has, and its supporters and events, apart from
// PauseAI UK's, each where its own country has them. Each flow on its own
// database.

const alliance = ALLIANCE_ORGANISATION;
const copy = supportersCopy.supporters;

test("March to Freeze AI's staff pages", async ({ page, flowDatabase }) => {
  story(
    "March to Freeze AI's staff pages are at its own address, in its blue, under its name. Someone who opens Supporters and Admin there logs in.",
  );
  addStaffAccountAt(flowDatabase, alliance, staffEmail(), ["supporters", "admin"]);
  await logInAsStaff(page, addressOf(alliance), staffEmail(), "/staff");
  const nav = page.getByRole("navigation", { name: staffVocabulary.siteTitle(alliance.name) });
  await expect(nav.getByText(staffVocabulary.siteTitle(alliance.name), { exact: true })).toBeVisible();
  await expect(page).toHaveTitle(new RegExp(`${staffVocabulary.siteTitle(alliance.name)}$`));
  // No cookie banner, as its country asks for none.
  await expect(page.getByRole("dialog", { name: "Cookie consent" })).toHaveCount(0);
  await frame(page, "Its dashboard");

  story(
    "Its scheduled jobs are its own: the tidying and the sending of its broadcasts, and none of PauseAI UK's imports.",
  );
  await page.goto(`${addressOf(alliance)}${staffHref.scheduledJobs}`);
  await expect(page.getByRole("link", { name: importRunsCopy.jobTitles["tidy-logs"] })).toBeVisible();
  await expect(page.getByRole("link", { name: importRunsCopy.jobTitles["send-mailings"] })).toBeVisible();
  await expect(page.getByRole("link", { name: importRunsCopy.jobTitles["import-civicrm"] })).toHaveCount(0);
  await frame(page, "Its scheduled jobs");

  story("The tidying's page says what it deletes, with its audit log and its errors linked.");
  await page.getByRole("link", { name: importRunsCopy.jobTitles["tidy-logs"] }).click();
  await expect(page).toHaveURL(`${addressOf(alliance)}${importPath("tidy-logs")}`);
  await expect(page.getByText(unmarked(jobsCopy.tidying.intro))).toBeVisible();
  for (const name of ["audit-log", "errors"]) {
    await expect(page.getByRole("link", { name: partWords(jobsCopy.tidying.intro, name), exact: true })).toBeVisible();
  }
  await frame(page, "The tidying's page");

  story("Its staff accounts are its own: who works there, and who else can log in.");
  await page.goto(`${addressOf(alliance)}${staffHref.accounts}`);
  // In the table, as the sidebar has their address too.
  await expect(page.getByRole("table").getByRole("link", { name: staffEmail() })).toBeVisible();
  await expect(page.getByText(accountsCopy.accounts.everyone(alliance.staffDomains))).toBeVisible();
  await frame(page, "Its staff accounts");

  story("An admin there ticks what each person opens, of those parts alone.");
  await page.goto(`${addressOf(alliance)}${staffHref.account(staffEmail())}`);
  const ticks = page.getByRole("region", { name: accountsCopy.account.permissionsTitle });
  // The section's tick, then its one part's, which has the section's name.
  await expect(ticks.getByRole("checkbox", { name: shellCopy.nav.sections.supporters })).toHaveCount(2);
  await expect(ticks.getByRole("checkbox", { name: shellCopy.nav.sections.supporters }).first()).toBeChecked();
  await expect(ticks.getByRole("checkbox", { name: shellCopy.nav.sections.politicians })).toHaveCount(0);
  await expect(ticks.getByRole("checkbox", { name: shellCopy.nav.parts["supporters/campaigns"] })).toHaveCount(0);
  await frame(page, "A person's page, with its parts to tick");

  story("Its audit log is its own: what was done there, and nothing done at PauseAI UK.");
  addRowsTo(
    flowDatabase,
    "audit_log",
    { actor: staffEmail(), action: "set organisation key", details: { service: "luma" }, org_id: alliance.id },
    { actor: "sync", action: "sync politicians" },
  );
  await page.goto(`${addressOf(alliance)}${staffHref.auditLog}`);
  await expect(page.getByRole("table")).toContainText("set organisation key");
  await expect(page.getByRole("table")).not.toContainText("sync politicians");
  await frame(page, "Its audit log");

  story("A job that isn't its own, or a part it hasn't got, such as Campaigns, is no page at its address.");
  // The browser logs each page's own 404 status as a failed load.
  expectConsole(/404 \(Not Found\)/);
  expect((await page.goto(`${addressOf(alliance)}${importPath("import-civicrm")}`))?.status()).toBe(404);
  expect((await page.goto(`${addressOf(alliance)}${staffHref.campaigns}`))?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(shellCopy.notFound.title);
  await frame(page, "Campaigns, which it hasn't got");
});

test("March to Freeze AI's sidebar", { tag: "@desktop-only" }, async ({ page, flowDatabase }) => {
  story("March to Freeze AI's sidebar has only the parts it has, for someone who opens Supporters and Admin there.");
  addStaffAccountAt(flowDatabase, alliance, staffEmail(), ["supporters", "admin"]);
  await logInAsStaff(page, addressOf(alliance), staffEmail(), staffHref.supporters);
  const nav = page.getByRole("navigation", { name: staffVocabulary.siteTitle(alliance.name) });
  const parts = [
    "supporters/people",
    "admin/scheduled-jobs",
    "admin/audit-log",
    "admin/errors",
    "admin/accounts",
  ] as const;
  for (const part of parts) await expect(nav.getByRole("link", { name: shellCopy.nav.parts[part] })).toBeVisible();
  await expect(nav.getByRole("link", { name: shellCopy.nav.parts["supporters/campaigns"] })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: shellCopy.nav.parts["politicians/people"] })).toHaveCount(0);
  await frame(page, "Its supporters, with its sidebar");

  story("Folded, the sidebar shows its mark in place of its logo.");
  await nav.getByRole("button", { name: shellCopy.nav.fold }).click();
  await expect(nav.getByRole("button", { name: shellCopy.nav.unfold })).toBeVisible();
  await frame(page, "The sidebar folded");
});

test("Each organisation's supporters are its own", async ({ page, request, flowDatabase }) => {
  story(
    "Jane Fixture has come to PauseAI UK's events, and signed up for March to Freeze AI's march. Each keeps her as its own supporter. Someone who works at both opens her page at PauseAI UK and writes a note.",
  );
  await importLuma(request, BASE);
  addSupportersAt(flowDatabase, alliance, [
    { first: "Jane", last: "Fixture", email: "jane.fixture@example.com" },
    { first: "Dana", last: "Treaty", email: "dana.alliance@example.com" },
  ]);
  addStaffAccount(flowDatabase, staffEmail(), WITH_SUPPORTERS);
  addStaffAccountAt(flowDatabase, alliance, staffEmail(), ["supporters"]);
  await logInAsStaff(page, BASE, staffEmail(), staffHref.supporters);
  await expect(page.getByRole("link", { name: "Alex Fixture" })).toBeVisible();
  await page.getByRole("link", { name: "Jane Fixture" }).click();
  const notes = page.getByRole("region", { name: notesCopy.notes.title });
  await notes.getByRole("button", { name: notesCopy.notes.write }).click();
  await notes.getByRole("textbox", { name: notesCopy.notes.note }).fill("Met her at the Leeds stall.");
  await notes.getByRole("button", { name: notesCopy.notes.add }).click();
  await expect(notes.getByRole("listitem")).toHaveCount(1);
  // The note can show before its box has closed.
  await expect(notes.getByRole("textbox", { name: notesCopy.notes.note })).toHaveCount(0);
  await frame(page, "Jane's page at PauseAI UK, with the note");

  story(
    "They log in at March to Freeze AI's address too, and see its supporters alone: nobody who is only PauseAI UK's.",
  );
  await logInAsStaff(page, addressOf(alliance), staffEmail(), staffHref.supporters);
  await expect(page.getByRole("link", { name: "Jane Fixture" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Dana Treaty" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Alex Fixture" })).toHaveCount(0);
  await frame(page, "March to Freeze AI's supporters");

  story("Its Jane is another supporter, with nothing of PauseAI UK's: no note, and none of its events.");
  await page.getByRole("link", { name: "Jane Fixture" }).click();
  await expect(page.getByRole("region", { name: notesCopy.notes.title }).getByRole("listitem")).toHaveCount(0);
  await expect(page.getByText("Met her at the Leeds stall.")).toHaveCount(0);
  await frame(page, "Jane's page at March to Freeze AI");

  story("A search there for someone only PauseAI UK knows finds nobody.");
  await page.goto(`${addressOf(alliance)}${staffHref.supporters}`);
  await page.getByRole("searchbox", { name: copy.filters.search }).fill("alex.fixture@example.com");
  await page.getByRole("button", { name: staffVocabulary.search }).click();
  await expect(page.getByText(supportersCopy.supporters.total(0))).toBeVisible();
  await frame(page, "Nobody found");
});

test("A supporter's state, on a map of the US", async ({ page, flowDatabase }) => {
  story(
    "March to Freeze AI's supporters are in the US, where a place is in a state. Dana signed up for its march with a ZIP code in San Francisco, and Luis with one in New York. Someone who opens its Supporters filters them by state.",
  );
  addPostalCodesAt(flowDatabase, alliance, [
    { code: "94103", place: "San Francisco", region: "CA", latitude: 37.7725, longitude: -122.4147 },
    { code: "10001", place: "New York", region: "NY", latitude: 40.7484, longitude: -73.9967 },
  ]);
  addSupportersAt(flowDatabase, alliance, [
    { first: "Dana", last: "Treaty", email: "dana.alliance@example.com", postalCode: "94103" },
    { first: "Luis", last: "Treaty", email: "luis.alliance@example.com", postalCode: "10001" },
  ]);
  addStaffAccountAt(flowDatabase, alliance, staffEmail(), ["supporters"]);
  await logInAsStaff(page, addressOf(alliance), staffEmail(), staffHref.supporters);
  const states = regionsOf(alliance);
  await addFilter(page, states.label, states.names.CA);
  await expect(page.getByRole("link", { name: "Dana Treaty" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Luis Treaty" })).toHaveCount(0);
  await frame(page, "Its supporters in California");

  story(
    "Its Activities filter offers only what its supporters can have: Luma's, its march's sign-up, wanting a march nearby and paper forms. None of PauseAI UK's members, letters to MPs or WhatsApp group.",
  );
  const filters = await openBubble(page.getByRole("button", { name: staffVocabulary.filters.add }));
  const activities = filters
    .locator("details")
    .filter({ has: page.locator("summary", { hasText: new RegExp(`^${copy.columns.badges}$`) }) });
  await openGroup(activities.locator("summary"));
  const { badges } = supportersCopy.supporters;
  await expect(activities.getByRole("link")).toHaveText([
    badges.lumaContact,
    badges.registered,
    badges.march,
    badges.marchNearby,
    badges.paper,
  ]);
  await frame(page, "Its Activities filter's choices");
  await page.keyboard.press("Escape");
  await expect(filters).toHaveCount(0);

  story("Dana's page says where she is, from her ZIP code, and shows it on a map of the US.");
  await page.getByRole("link", { name: "Dana Treaty" }).click();
  await expect(page.getByText(`San Francisco, ${states.names.CA}`)).toBeVisible();
  await expect(page.getByText(copy.detail.placeFrom.postcode("94103", "ZIP code"), { exact: true })).toBeVisible();
  await frame(page, "Dana's page");
});

test("March to Freeze AI's events", async ({ page, request, flowDatabase }) => {
  story(
    "March to Freeze AI has Events, from its own calendar on Luma, which has no tags: the march in San Francisco, and a teach-in in New York. Its Luma import has run. Someone who opens Outreach there opens Events.",
  );
  addToLuma(
    {
      events: [
        lumaEvent(
          "evt-treaty-march",
          "March to Freeze AI",
          "2030-02-13T20:00:00Z",
          { city: "San Francisco" },
          {
            timezone: "America/Los_Angeles",
          },
        ),
        lumaEvent(
          "evt-treaty-teach-in",
          "Treaty teach-in",
          "2030-01-25T02:00:00Z",
          { city: "New York" },
          {
            timezone: "America/New_York",
            guests: [
              {
                ...lumaGuest(
                  "evt-treaty-teach-in",
                  { name: "Dana Treaty", email: "dana.alliance@example.com" },
                  "2030-01-10T18:00:00Z",
                ),
                registration_answers: [{ label: "What's your ZIP code?", value: "94103-1234" }],
              },
            ],
          },
        ),
      ],
      alone: true,
    },
    { scope: flowDatabase, dir: LUMA_DIR },
  );
  addLumaKeyAt(flowDatabase, alliance);
  const run = await request.post(`${BASE}/api/cron/import-luma`, {
    headers: { Authorization: "Bearer fixture-cron-secret" },
    data: { org: alliance.id },
  });
  expect(run.ok()).toBe(true);
  addStaffAccountAt(flowDatabase, alliance, staffEmail(), ["outreach"]);
  await logInAsStaff(page, addressOf(alliance), staffEmail(), staffHref.events);
  // Exactly, as the sidebar's heading starts with the same name.
  await expect(page.getByRole("link", { name: "March to Freeze AI", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: partWords(eventsCopy.events.intro, "calendar") })).toHaveAttribute(
    "href",
    lumaCalendarOf(alliance),
  );
  await frame(page, "Its events");

  story(
    "The teach-in's time is New York's, where it is, which says so, as March to Freeze AI's staff pages are in Pacific time.",
  );
  await page.getByRole("link", { name: "Treaty teach-in" }).click();
  await expect(page).toHaveURL(`${addressOf(alliance)}${staffHref.event("evt-treaty-teach-in")}`);
  await expect(page.getByText("Jan 24, 2030, 9:00 PM EST")).toBeVisible();
  story(
    "Dana answered its question \"What's your ZIP code?\" on Luma with a ZIP+4. Its guests' column is headed ZIP code, as the US calls one, and has her five digits.",
  );
  const guests = page.getByRole("region", { name: eventsCopy.event.guests });
  await expect(guests.locator("thead th").nth(1)).toHaveText(eventsCopy.event.columns.postcode("ZIP code"));
  await expect(guests.getByRole("row").filter({ hasText: "Dana Treaty" })).toContainText("94103");
  await frame(page, "The teach-in, in New York's time");
});
