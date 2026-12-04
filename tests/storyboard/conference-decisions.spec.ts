import type { Page } from "@playwright/test";
import { conferencesCopy } from "@/app/(staff)/staff/_components/conferences/copy";
import { eventsCopy } from "@/app/(staff)/staff/_components/events/copy";
import { addPauseCon, addPauseConEvents, addPauseConPlace, signUpByForm } from "./conference-steps";
import { emailFrame } from "./email-frame";
import { BASE, expect, frame, madeUpAddress, story, test } from "./fixtures";
import { addStaffAccount, logInAsStaff, staffEmail } from "./login-steps";
import { newestEmail } from "./outbox-steps";
import type { Section } from "./report/frames";
import { inView } from "./settle";

export const section: Section = { name: "PauseCon decisions", part: "Staff pages", order: 123 };

// Staff deciding who gets a place at PauseCon London 2027's special guest
// panel, whose places Luma holds as waiting until a host approves them. The
// same made-up people as the sign-up's flows: Jane asks by the form for the
// panel and a bed, Ali comes to the lobby and needs no decision, Tom asks
// for a bed alone, and Priya registers for the panel on Luma without our
// form.

const STAFF_PAGE = "/staff/conferences/pausecon-london-2027";
const copy = conferencesCopy.conference.waiting;
/** When the Luma import found each place waiting: before anyone signed up by the form. */
const ON_LUMA = "2026-10-15T18:00:00Z";

/** Jane and Priya, each with an address of the flow's own, as a flow runs. */
const jane = () => ({ name: "Jane Smith", email: madeUpAddress("Jane Smith", 21) });
const priya = () => ({ name: "Priya Patel", email: madeUpAddress("Priya Patel", 22) });

/**
 * PauseCon as its sign-ups have left it: its events and the conference, made
 * by this flow's staff member, who sees supporters and so watches it; Jane,
 * Ali and Tom signed up by the form; and Luma holding Jane's place at the
 * panel and Priya's as waiting, as the import found them.
 */
async function setUp(page: Page, database: string) {
  addPauseConEvents(database);
  addStaffAccount(database, staffEmail(), ["supporters"]);
  addPauseCon(database, staffEmail());
  await signUpByForm(page, { ...jane(), days: ["saturday", "panel"], bed: true, phone: "07700 900201" });
  await signUpByForm(page, {
    name: "Ali Khan",
    email: madeUpAddress("Ali Khan", 23),
    days: ["lobby"],
    bed: false,
    address: "1 High Street",
    phone: "07700 900202",
  });
  await signUpByForm(page, {
    name: "Tom Brown",
    email: madeUpAddress("Tom Brown", 24),
    days: ["sunday"],
    bed: true,
    phone: "07700 900203",
  });
  addPauseConPlace(database, "saturday", jane(), false, ON_LUMA);
  addPauseConPlace(database, "panel", jane(), true, ON_LUMA);
  addPauseConPlace(database, "panel", priya(), true, ON_LUMA);
}

/** Runs the sending job, whose sweep counts the people waiting at each conference. */
async function sweep(page: Page) {
  const res = await page.request.post(`${BASE}/api/cron/send-mailings`, {
    headers: { Authorization: "Bearer fixture-cron-secret" },
  });
  expect(res.ok()).toBe(true);
}

/** The conference's page, logged in, at its card of people waiting. */
async function openWaiting(page: Page) {
  await logInAsStaff(page, BASE, staffEmail());
  await page.goto(`${BASE}${STAFF_PAGE}`);
  const waiting = page.getByRole("region", { name: copy.title });
  await expect(waiting).toBeVisible();
  return waiting;
}

/** Someone's row in the card of people waiting, by their name. */
const personRow = (waiting: ReturnType<Page["getByRole"]>, name: string) =>
  waiting.getByRole("listitem").filter({ has: waiting.page().getByText(name, { exact: true }) });

test("People waiting for a decision", async ({ page, flowDatabase }) => {
  story(
    "Jane has signed up by the form for the Saturday and the special guest panel, and asked for a bed. Priya found the panel on Luma and registered there, without our form. The panel's places need approval, so Luma holds both as waiting. Tom asked for a bed alone, and Ali for the lobby alone.",
  );
  await setUp(page, flowDatabase);

  story(
    "Every quarter of an hour the site counts the people waiting at each conference. Finding two, it emails the staff watching PauseCon, and those notified about all of Events. Whoever made the conference watches it.",
  );
  await sweep(page);
  // It goes to the admin on All for Events too, so the staff member's address is one of those it's to.
  const email = newestEmail((one) => one.To.includes(staffEmail()))!;
  expect(email.Subject).toContain("PauseCon London 2027");
  await emailFrame(page, email, "The email to staff watching PauseCon");

  story(
    "The sidebar counts them beside Conferences. The conference's page lists everyone waiting, who asked first first: Jane and Priya for the panel, and Tom for a bed, which staff can't decide on the site yet.",
  );
  const waiting = await openWaiting(page);
  await expect(personRow(waiting, "Jane Smith")).toContainText(copy.place("PauseCon: special guest panel"));
  await expect(personRow(waiting, "Priya Patel")).toContainText(copy.onLumaOnly);
  await expect(personRow(waiting, "Tom Brown")).toContainText(copy.bedLater);
  await expect(waiting.getByText("Ali Khan")).toHaveCount(0);
  await frame(page, "The conference's page, with the people waiting");
});

test("Staff approve a panel place", async ({ page, flowDatabase }) => {
  story(
    "Jane and Priya wait for a place at the panel. Staff open the conference's page to decide, each person a row of their own.",
  );
  await setUp(page, flowDatabase);
  await sweep(page);
  const waiting = await openWaiting(page);

  story(
    "Jane's row shows her answers to the form, and what she has done with us, which her name leads to on her supporter page.",
  );
  const janeRow = personRow(waiting, "Jane Smith");
  await expect(janeRow.getByRole("link", { name: "Jane Smith" })).toHaveAttribute("href", /\/staff\/supporters\/\d+$/);
  await expect(janeRow).toContainText("Nobody knows how to control what the labs are racing to build.");
  await inView(janeRow);
  await frame(page, "Jane's answers and history");

  story(
    "They press Approve for her place. The site tells Luma, which emails Jane to say she's going. Her place leaves the list, and she stays in it for her bed, which can't be decided on the site yet. Her row in the sign-ups now says she's going to the panel.",
  );
  await janeRow.getByRole("button", { name: copy.decide.approved }).click();
  await expect(janeRow).not.toContainText(copy.place("PauseCon: special guest panel"));
  await expect(janeRow).toContainText(copy.bed);
  const signups = page.getByRole("region", { name: conferencesCopy.conference.signups.title });
  await expect(signups.getByRole("row").filter({ hasText: "Jane Smith" })).not.toContainText(
    eventsCopy.event.statuses.pending_approval,
  );
  await inView(janeRow);
  await frame(page, "Jane's place approved, her bed still waiting");

  story(
    "Priya registered on Luma alone, so she has no answers, and is new to us. Staff approve her place with the same button, and Luma emails her too.",
  );
  const priyaRow = personRow(waiting, "Priya Patel");
  await expect(priyaRow).toContainText(copy.newToUs);
  await inView(priyaRow);
  await frame(page, "Priya, who registered on Luma");
  await priyaRow.getByRole("button", { name: copy.decide.approved }).click();
  await expect(personRow(waiting, "Priya Patel")).toHaveCount(0);
  await expect(personRow(waiting, "Tom Brown")).toBeVisible();
  await inView(waiting);
  await frame(page, "Priya's place approved, Jane and Tom still waiting for beds");
});

test("Staff decline a panel place", async ({ page, flowDatabase }) => {
  story(
    "The panel has fewer places than people who want one. Staff decide Priya can't have one this time, and press Decline for her place.",
  );
  await setUp(page, flowDatabase);
  await sweep(page);
  const waiting = await openWaiting(page);
  await personRow(waiting, "Priya Patel").getByRole("button", { name: copy.decide.declined }).click();

  story(
    "The site tells Luma, which emails Priya to say she hasn't got a place. She leaves the list. Jane is still waiting for her place and her bed, and Tom for his bed.",
  );
  await expect(personRow(waiting, "Priya Patel")).toHaveCount(0);
  await expect(personRow(waiting, "Jane Smith")).toBeVisible();
  await inView(waiting);
  await frame(page, "The list after declining Priya");
});
