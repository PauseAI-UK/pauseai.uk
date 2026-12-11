import type { Locator, Page } from "@playwright/test";
import { conferencesCopy } from "@/app/(staff)/staff/_components/conferences/copy";
import { conferenceCopy } from "@/lib/conferences/copy";
import { conferenceEmailsCopy as emails } from "@/lib/conferences/sent-copy";
import { pauseConNightsCopy as nights } from "@/lib/content/pauseai-uk/pausecon-nights";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import { eventsCopy } from "@/app/(staff)/staff/_components/events/copy";
import { addPauseCon, pauseConOnLuma, signUpByForm, type LumaPlace } from "./conference-steps";
import { importFromLuma, lumaEvent, lumaGuest } from "./supporter-steps";
import { emailFrame } from "./email-frame";
import { BASE, expect, frame, madeUpAddress, story, test } from "./fixtures";
import { addStaffAccount, logInAsStaff, staffEmail, WITH_SUPPORTERS } from "./login-steps";
import { newestEmail, newestEmailTo } from "./outbox-steps";
import type { Section } from "./report/frames";
import { hydrated, inView, openBubble } from "./settle";

export const section: Section = { name: "PauseCon decisions", part: "Staff pages", order: 123 };

// Staff deciding who gets a place at PauseCon UK 2027's special guest
// panel, whose places Luma holds as waiting until a host approves them, and
// who gets a bed, which the site decides itself; and someone whose bed is
// approved choosing their nights. The same made-up people as the sign-up's
// flows: Jane asks by the form for the panel and a bed, Ali comes to the
// lobby and needs no decision, Tom asks for a bed alone, and Priya
// registers for the panel on Luma without our form. Jane is going to the
// march in April, a big event on our Luma calendar.

const copy = conferencesCopy.conference;
const review = conferencesCopy.review;
const waitingWords = conferenceCopy.waitingNotification;
/** When the Luma import found each place waiting: before anyone signed up by the form. */
const ON_LUMA = "2026-10-15T18:00:00Z";
/** When Priya registered for the panel on Luma: before Jane, so she's first to review. */
const PRIYA_ON_LUMA = "2026-10-15T09:00:00Z";

/** A big event to come, tagged Big events on Luma: a march, after PauseCon. */
const MARCH = { id: "evt-big-march", name: "March Against AI Extinction", at: "2027-04-10T12:00:00Z" };

/** The number Tom's address is made up with, unless a flow gives him one of its own. */
const TOM = 24;

/** Jane and Priya, each with an address of the flow's own, as a flow runs. */
const jane = () => ({ name: "Jane Smith", email: madeUpAddress("Jane Smith", 21) });
const priya = () => ({ name: "Priya Patel", email: madeUpAddress("Priya Patel", 22) });

/**
 * The march on Luma, with Jane going: an event we manage, tagged Big events
 * and London.
 */
const march = () =>
  lumaEvent(
    MARCH.id,
    MARCH.name,
    MARCH.at,
    { city: "London" },
    {
      tags: [
        { id: "tag-fixture-big-events", name: "Big events" },
        { id: "tag-fixture-london", name: "London" },
      ],
      guests: [lumaGuest(MARCH.id, jane(), ON_LUMA)],
    },
  );

/**
 * PauseCon as its sign-ups have left it: Luma holding Jane's place at the
 * panel and Priya's as waiting, and Jane going to the march, which the
 * import copied, linking each to a supporter; the conference, made by this
 * flow's staff member, who sees supporters and so watches it; and Jane, Ali
 * and Tom signed up by the form. Answers its staff page.
 */
async function setUp(page: Page, database: string, tomAt = TOM): Promise<string> {
  const places: LumaPlace[] = [
    { day: "saturday", ...jane(), at: ON_LUMA },
    { day: "panel", ...jane(), pending: true, at: ON_LUMA },
    { day: "panel", ...priya(), pending: true, at: PRIYA_ON_LUMA },
  ];
  await importFromLuma(page.request, database, [...pauseConOnLuma(places), march()]);
  addStaffAccount(database, staffEmail(), WITH_SUPPORTERS);
  const staffPage = addPauseCon(database, staffEmail());
  await signUpByForm(page, {
    ...jane(),
    days: ["saturday", "panel"],
    bed: true,
    phone: "07700 900201",
    march: true,
  });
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
    email: madeUpAddress("Tom Brown", tomAt),
    days: ["sunday"],
    bed: true,
    phone: "07700 900203",
  });
  return staffPage;
}

/** Runs the sending job, whose sweep counts the people waiting at each conference. */
async function sweep(page: Page) {
  const res = await page.request.post(`${BASE}/api/cron/send-mailings`, {
    headers: { Authorization: "Bearer fixture-cron-secret" },
  });
  expect(res.ok()).toBe(true);
}

/** The conference's page, `staffPage`, logged in. */
async function openConference(page: Page, staffPage: string) {
  await logInAsStaff(page, BASE, staffEmail());
  await page.goto(`${BASE}${staffPage}`);
  await expect(page.getByRole("heading", { level: 1, name: "PauseCon UK 2027" })).toBeVisible();
}

/** The review once it shows the person named, their name heading the page: the page's main part. */
async function onReview(page: Page, name: string) {
  await expect(page.getByRole("heading", { level: 1, name, exact: true })).toBeVisible();
  return page.getByRole("main");
}

/** The march's row in the review's card of big events to come. */
const bigEvent = (person: Locator) =>
  person.getByRole("list", { name: review.bigEventsTitle }).getByRole("listitem").filter({ hasText: MARCH.name });

/** Where the review is in the queue, as the page shows it: over the list, or on a phone the line that opens it. */
const where = (page: Page, at: number, of: number) => page.getByText(review.position(at, of)).filter({ visible: true });

test("People waiting for a decision", async ({ page, flowDatabase }) => {
  story(
    "Jane has signed up by the form for the Saturday and the special guest panel, and asked for a bed. Priya found the panel on Luma and registered there, without our form. The panel's places need approval, so Luma holds both as waiting. Tom asked for a bed alone, and Ali for the lobby alone.",
  );
  const staffPage = await setUp(page, flowDatabase);

  story(
    "Every quarter of an hour the site counts the people waiting at each conference, for a place or a bed. Finding three, it emails the staff watching PauseCon, and those notified about all of Events. Whoever made the conference watches it.",
  );
  await sweep(page);
  // It goes to the admin on All for Events too, so the staff member's address is one of those it's to.
  const email = newestEmail((one) => one.To.includes(staffEmail()))!;
  expect(email.Subject).toContain("PauseCon UK 2027");
  expect(email.TextBody).toContain(`${staffPage}/review`);
  await emailFrame(page, email, "The email to staff watching PauseCon");

  story(
    "The sidebar counts them beside Conferences. On the conference's page the same notification shows as a strip, its pill counting the three, and the band counts the places and beds waiting. Jane's and Tom's rows in the sign-ups have Decide beside them.",
  );
  await openConference(page, staffPage);
  await expect(page.getByText(waitingWords.title("PauseCon UK 2027"))).toBeVisible();
  const signups = page.getByRole("region", { name: copy.signups.title });
  await expect(
    signups.getByRole("row").filter({ hasText: "Jane Smith" }).getByRole("link", { name: copy.signups.review }),
  ).toBeVisible();
  await expect(
    signups.getByRole("row").filter({ hasText: "Ali Khan" }).getByRole("link", { name: copy.signups.review }),
  ).toHaveCount(0);
  await frame(page, "The conference's page, with the strip");

  story(
    "The strip's button, like the email's link, opens the review at whoever asked first: Priya. Everyone waiting is listed beside her. She registered on Luma alone, so she has no answers. The import made her a supporter, so her name leads to her page, and she first came through Luma. Under them are the big events to come, and she isn't registered for the march in April.",
  );
  await page.getByRole("link", { name: waitingWords.action }).click();
  const priya = await onReview(page, "Priya Patel");
  await expect(where(page, 1, 3)).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "Priya Patel" }).getByRole("link")).toBeVisible();
  await expect(bigEvent(priya)).toContainText(review.notRegistered);
  await expect(priya).toContainText(review.onLumaOnly);
  await frame(page, "The review, at Priya");
});

test("Staff approve panel places", async ({ page, flowDatabase }) => {
  story("Jane and Priya wait for a place at the panel. Staff open the review from the conference's page.");
  const staffPage = await setUp(page, flowDatabase);
  await sweep(page);
  await openConference(page, staffPage);
  await page.getByRole("link", { name: waitingWords.action }).click();
  const priya = await onReview(page, "Priya Patel");

  story(
    "They press Approve for Priya's place. The site tells Luma, which emails her to say she's going, and the top of the page says so. The review moves on to Jane. Her name heads the page and leads to her supporter page, with what she has done with us under it. Below are her answers to the form, then the march in April, which she's going to.",
  );
  await priya.getByRole("button", { name: review.decide.approved }).first().click();
  const jane = await onReview(page, "Jane Smith");
  await expect(page.getByText(review.decided.place.approved("Priya Patel"))).toBeVisible();
  await expect(where(page, 1, 2)).toBeVisible();
  await expect(bigEvent(jane)).toContainText(eventsCopy.event.statuses.approved);
  await expect(jane).toContainText("Nobody knows how to control what the labs are racing to build.");
  await expect(page.getByRole("heading", { level: 1 }).getByRole("link", { name: "Jane Smith" })).toHaveAttribute(
    "href",
    /\/staff\/supporters\/people\/\d+$/,
  );
  await frame(page, "Priya approved, Jane next");

  story(
    "They approve Jane's place too, and Luma emails her. She stays on the review, as her bed still waits, now the only thing she asks for.",
  );
  await jane.getByRole("button", { name: review.decide.approved }).first().click();
  await expect(page.getByText(review.decided.place.approved("Jane Smith"))).toBeVisible();
  await expect(jane.getByRole("button", { name: review.decide.approved })).toHaveCount(1);
  await frame(page, "Jane's place approved, her bed waiting");

  story("Back on the conference's page, Jane's row says she's going to the panel.");
  await page.goto(`${BASE}${staffPage}`);
  const signups = page.getByRole("region", { name: copy.signups.title });
  const janeRow = signups.getByRole("row").filter({ hasText: "Jane Smith" });
  await expect(janeRow.getByRole("img", { name: eventsCopy.event.statuses.approved }).first()).toBeVisible();
  await expect(janeRow.getByRole("img", { name: eventsCopy.event.statuses.pending_approval })).toHaveCount(0);
  await inView(signups);
  await frame(page, "The conference's page, Jane going to the panel");
});

test("Staff decline a place, straight from the sign-ups", async ({ page, flowDatabase }) => {
  story(
    "Staff want to decide Jane's place now, without going through the queue. Her row in the sign-ups has Decide, which opens the review at her, though Priya asked first.",
  );
  const staffPage = await setUp(page, flowDatabase);
  await sweep(page);
  await openConference(page, staffPage);
  const signups = page.getByRole("region", { name: copy.signups.title });
  await signups
    .getByRole("row")
    .filter({ hasText: "Jane Smith" })
    .getByRole("link", { name: copy.signups.review })
    .click();
  const jane = await onReview(page, "Jane Smith");
  await expect(where(page, 2, 3)).toBeVisible();
  await frame(page, "The review, at Jane");

  story(
    "The panel has fewer places than people who want one, so they press Decline for her place. The site tells Luma, which emails Jane to say she hasn't got a place, and the top of the page says so. Her bed still waits, so she stays on the review.",
  );
  await jane.getByRole("button", { name: review.decide.declined }).first().click();
  await expect(page.getByText(review.decided.place.declined("Jane Smith"))).toBeVisible();
  await expect(where(page, 2, 3)).toBeVisible();
  await frame(page, "Jane's place declined");
});

/**
 * Tom's address in each flow that emails him about his bed, its own, as
 * flows running at once share the outbox: the number his address is made
 * up with.
 */
const TOM_APPROVED = 25;
const TOM_AGAIN = 26;
const TOM_DECLINED = 27;
const tom = (at: number) => madeUpAddress("Tom Brown", at);

/** The review at Tom, who waits for a bed alone, opened from his row in the sign-ups on the conference's page, `staffPage`. */
async function reviewTom(page: Page, staffPage: string) {
  await openConference(page, staffPage);
  await page
    .getByRole("region", { name: copy.signups.title })
    .getByRole("row")
    .filter({ hasText: "Tom Brown" })
    .getByRole("link", { name: copy.signups.review })
    .click();
  return onReview(page, "Tom Brown");
}

test("Staff approve a bed, and the nights are chosen", async ({ page, flowDatabase }) => {
  story(
    "Tom asked for a bed and nothing else. Staff open the review at him from his row in the conference's sign-ups.",
  );
  const staffPage = await setUp(page, flowDatabase, TOM_APPROVED);
  const tomOnReview = await reviewTom(page, staffPage);
  await expect(tomOnReview).toContainText(review.bedLine);
  await frame(page, "The review, at Tom's bed");

  story(
    "They press Approve. The site keeps the decision and emails Tom his own link to tell us his nights, and the top of the page says so. The review moves on to whoever's next.",
  );
  await tomOnReview.getByRole("button", { name: review.decide.approved }).click();
  await expect(page.getByText(review.decided.bed.approved("Tom Brown"))).toBeVisible();
  await frame(page, "Tom's bed approved");

  story("The email Tom gets, from our own address, so a reply reaches us.");
  const email = newestEmailTo(tom(TOM_APPROVED))!;
  expect(email.Subject).toBe(emails.bedApproved.subject("PauseCon UK 2027"));
  await emailFrame(page, email, "The email saying Tom has a bed");

  story(
    "The link opens the organisers' accommodation form. The first night is for those arriving the night before, and the last says how few places it has.",
  );
  const path = new URL(/https?:\/\/\S+\/nights\/[\w-]+/.exec(email.TextBody)![0]).pathname;
  await page.goto(`${BASE}${path}`);
  await hydrated(page);
  await expect(page.getByRole("textbox", { name: nights.emergency.label })).toBeVisible();
  await frame(page, "The accommodation form");

  story(
    "He fills it in: an emergency contact, two nights, who he'd like to share with, and the box saying he'll come.",
  );
  await page.getByLabel(nights.emergency.label).fill("Sam Brown, 07700 900456");
  await page.getByRole("checkbox", { name: /^Saturday 27 February/ }).check();
  await page.getByRole("checkbox", { name: /^Sunday 28 February/ }).check();
  await page.getByRole("textbox", { name: /^Is there anyone/ }).fill("Jane Smith");
  await page.getByRole("checkbox", { name: nights.confirm.label }).check();
  await frame(page, "The form filled in");

  story("He sends it, and the organisers' thanks takes the form's place.");
  await page.getByRole("button", { name: nights.submit }).click();
  await expect(page.getByRole("heading", { name: nights.done })).toBeVisible();
  await frame(page, "Thanks for the nights");

  story("The conference's page shows his nights in his row of the sign-ups.");
  await openConference(page, staffPage);
  const signups = page.getByRole("region", { name: copy.signups.title });
  await expect(
    signups.getByRole("row").filter({ hasText: "Tom Brown" }).getByRole("img", { name: "Sat 27 Feb, Sun 28 Feb" }),
  ).toBeVisible();
  await inView(signups);
  await frame(page, "Tom's nights on the conference's page");

  story(
    "Download, over the sign-ups, gives every sign-up as a spreadsheet for booking beds: a column for each night, and every answer, his emergency contact among them.",
  );
  const menu = await openBubble(signups.getByRole("button", { name: staffVocabulary.lists.download }));
  const csv = menu.getByRole("link", { name: staffVocabulary.lists.formats.csv });
  const download = await (await page.request.get(`${BASE}${await csv.getAttribute("href")}`)).text();
  expect(download).toContain("Sam Brown, 07700 900456");
  await frame(page, "The sign-ups' downloads", { window: true });
});

test("The nights link, used again", async ({ page, flowDatabase }) => {
  story("Tom's bed is approved, and he has told us his nights. He opens the link in the email again.");
  const staffPage = await setUp(page, flowDatabase, TOM_AGAIN);
  await (await reviewTom(page, staffPage)).getByRole("button", { name: review.decide.approved }).click();
  await expect(page.getByText(review.decided.bed.approved("Tom Brown"))).toBeVisible();
  const path = new URL(/https?:\/\/\S+\/nights\/[\w-]+/.exec(newestEmailTo(tom(TOM_AGAIN))!.TextBody)![0]).pathname;
  const sent = await page.request.post(`${BASE}/api/pausecon-uk-2027/nights`, {
    data: { token: path.split("/").at(-1), emergency: "Sam Brown", nights: ["2027-02-27"], confirm: true },
  });
  expect(await sent.json()).toEqual({ ok: true });
  await page.goto(`${BASE}${path}`);
  await hydrated(page);
  await expect(page.getByRole("heading", { name: nights.sent.title })).toBeVisible();
  await frame(page, "The nights already sent");

  story("A link cut short when it was copied finds nobody's form.");
  await page.goto(`${BASE}${path.slice(0, -4)}`);
  await hydrated(page);
  await expect(page.getByRole("heading", { name: nights.broken.title })).toBeVisible();
  await frame(page, "A link that doesn't work");
});

test("Staff decline a bed", async ({ page, flowDatabase }) => {
  story("There are fewer beds than people who want one. Staff open the review at Tom, and press Decline for his bed.");
  const staffPage = await setUp(page, flowDatabase, TOM_DECLINED);
  await (await reviewTom(page, staffPage)).getByRole("button", { name: review.decide.declined }).click();
  await expect(page.getByText(review.decided.bed.declined("Tom Brown"))).toBeVisible();
  // The banner comes before the review moves on from Tom: it has once he's out of the queue.
  await expect(page.getByText(review.position(1, 2)).filter({ visible: true })).toBeVisible();
  await frame(page, "Tom's bed declined");

  story("The site emails Tom to say so, with no link.");
  const email = newestEmailTo(tom(TOM_DECLINED))!;
  expect(email.Subject).toBe(emails.bedDeclined.subject("PauseCon UK 2027"));
  await emailFrame(page, email, "The email saying there's no bed");
});
