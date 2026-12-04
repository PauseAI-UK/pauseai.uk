import type { Page } from "@playwright/test";
import { conferencesCopy } from "@/app/(staff)/staff/_components/conferences/copy";
import { conferenceCopy } from "@/lib/conferences/copy";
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
const copy = conferencesCopy.conference;
const review = conferencesCopy.review;
const waitingWords = conferenceCopy.waitingNotification;
/** When the Luma import found each place waiting: before anyone signed up by the form. */
const ON_LUMA = "2026-10-15T18:00:00Z";
/** When Priya registered for the panel on Luma: before Jane, so she's first to review. */
const PRIYA_ON_LUMA = "2026-10-15T09:00:00Z";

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
  addPauseConPlace(database, "panel", priya(), true, PRIYA_ON_LUMA);
}

/** Runs the sending job, whose sweep counts the people waiting at each conference. */
async function sweep(page: Page) {
  const res = await page.request.post(`${BASE}/api/cron/send-mailings`, {
    headers: { Authorization: "Bearer fixture-cron-secret" },
  });
  expect(res.ok()).toBe(true);
}

/** The conference's page, logged in. */
async function openConference(page: Page) {
  await logInAsStaff(page, BASE, staffEmail());
  await page.goto(`${BASE}${STAFF_PAGE}`);
  await expect(page.getByRole("heading", { level: 1, name: "PauseCon London 2027" })).toBeVisible();
}

/** The review once it shows the person named, their name heading the page: the page's main part. */
async function onReview(page: Page, name: string) {
  await expect(page.getByRole("heading", { level: 1, name, exact: true })).toBeVisible();
  return page.getByRole("main");
}

/** Where the review is in the queue, as the page shows it: over the list, or on a phone the line that opens it. */
const where = (page: Page, at: number, of: number) => page.getByText(review.position(at, of)).filter({ visible: true });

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
    "The sidebar counts them beside Conferences. On the conference's page the same notification shows as a strip, its pill counting the two, and the band counts them too. Jane's row in the sign-ups has Review beside it.",
  );
  await openConference(page);
  await expect(page.getByText(waitingWords.title("PauseCon London 2027"))).toBeVisible();
  const signups = page.getByRole("region", { name: copy.signups.title });
  await expect(
    signups.getByRole("row").filter({ hasText: "Jane Smith" }).getByRole("link", { name: copy.signups.review }),
  ).toBeVisible();
  await expect(
    signups.getByRole("row").filter({ hasText: "Ali Khan" }).getByRole("link", { name: copy.signups.review }),
  ).toHaveCount(0);
  await frame(page, "The conference's page, with the strip");

  story(
    "The strip's button, like the email's link, opens the review of places at whoever asked first: Priya. Everyone waiting is listed beside her. She registered on Luma alone, so she has no answers, and is new to us.",
  );
  await page.getByRole("link", { name: waitingWords.action }).click();
  const priya = await onReview(page, "Priya Patel");
  await expect(where(page, 1, 2)).toBeVisible();
  await expect(priya).toContainText(review.onLumaOnly);
  await frame(page, "The review, at Priya");
});

test("Staff approve panel places", async ({ page, flowDatabase }) => {
  story("Jane and Priya wait for a place at the panel. Staff open the review from the conference's page.");
  await setUp(page, flowDatabase);
  await sweep(page);
  await openConference(page);
  await page.getByRole("link", { name: waitingWords.action }).click();
  const priya = await onReview(page, "Priya Patel");

  story(
    "They press Approve for Priya's place. The site tells Luma, which emails her to say she's going, and the review moves on to Jane, the last waiting. Her name heads the page and leads to her supporter page, with what she has done with us under it, and her answers to the form below.",
  );
  await priya.getByRole("button", { name: review.decide.approved }).first().click();
  const jane = await onReview(page, "Jane Smith");
  await expect(where(page, 1, 1)).toBeVisible();
  await expect(jane).toContainText("Nobody knows how to control what the labs are racing to build.");
  await expect(page.getByRole("heading", { level: 1 }).getByRole("link", { name: "Jane Smith" })).toHaveAttribute(
    "href",
    /\/staff\/supporters\/\d+$/,
  );
  await frame(page, "Priya approved, Jane next");

  story(
    "They approve Jane's place too, and Luma emails her. Her bed's buttons can't be pressed yet, as beds come later, so nobody is left to review.",
  );
  await jane.getByRole("button", { name: review.decide.approved }).first().click();
  await expect(page.getByText(review.none)).toBeVisible();
  await frame(page, "Nobody left waiting");

  story("Back on the conference's page the strip has gone, and Jane's row says she's going to the panel.");
  await page.goto(`${BASE}${STAFF_PAGE}`);
  await expect(page.getByText(waitingWords.title("PauseCon London 2027"))).toHaveCount(0);
  const signups = page.getByRole("region", { name: copy.signups.title });
  await expect(signups.getByRole("row").filter({ hasText: "Jane Smith" })).not.toContainText(
    eventsCopy.event.statuses.pending_approval,
  );
  await inView(signups);
  await frame(page, "The conference's page, nobody waiting");
});

test("Staff decline a place, straight from the sign-ups", async ({ page, flowDatabase }) => {
  story(
    "Staff want to decide Jane's place now, without going through the queue. Her row in the sign-ups has Review, which opens the review at her, though Priya asked first.",
  );
  await setUp(page, flowDatabase);
  await sweep(page);
  await openConference(page);
  const signups = page.getByRole("region", { name: copy.signups.title });
  await signups
    .getByRole("row")
    .filter({ hasText: "Jane Smith" })
    .getByRole("link", { name: copy.signups.review })
    .click();
  const jane = await onReview(page, "Jane Smith");
  await expect(where(page, 2, 2)).toBeVisible();
  await frame(page, "The review, at Jane");

  story(
    "The panel has fewer places than people who want one, so they press Decline. The site tells Luma, which emails Jane to say she hasn't got a place, and the review moves on to Priya.",
  );
  await jane.getByRole("button", { name: review.decide.declined }).first().click();
  await onReview(page, "Priya Patel");
  await expect(where(page, 1, 1)).toBeVisible();
  await frame(page, "Jane declined, Priya next");
});
