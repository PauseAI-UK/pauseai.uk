import { partWords, unmarked } from "@/lib/marked";
import type { Page } from "@playwright/test";
import { conferencesCopy } from "@/app/(staff)/staff/_components/conferences/copy";
import { eventsCopy } from "@/app/(staff)/staff/_components/events/copy";
import { PAUSECON_LOBBY_CAMPAIGN, type PauseConDay } from "@/lib/conferences/pausecon-uk-2027";
import { conferenceEmailsCopy } from "@/lib/conferences/sent-copy";
import { copy as campaignCopy } from "@/lib/content/pauseai-uk/email-your-mp";
import { pauseConSignupCopy as copy } from "@/lib/content/pauseai-uk/pausecon-signup";
import { addLobbyCampaign, addPauseCon, PAUSECON, signUpByForm, pauseConOnLuma } from "./conference-steps";
import { importFromLuma } from "./supporter-steps";
import { emailFrame } from "./email-frame";
import { BASE, expect, frame, madeUpAddress, story, test } from "./fixtures";
import { addStaffAccount, logInAsStaff, staffEmail, WITH_SUPPORTERS } from "./login-steps";
import { newestEmailTo } from "./outbox-steps";
import type { Section } from "./report/frames";
import { hydrated, inView, scrollSettled } from "./settle";
import { fakeTurnstile } from "./turnstile-steps";

export const section: Section = { name: "PauseCon sign-up", part: "Public site", order: 42 };

// Signing up for PauseCon UK 2027: its page, its form on a page of its
// own, what the form's page says once it's sent, the email to someone who
// asked for a bed or the panel, and the sign-up as staff then see it. The
// same made-up people as the flows of the conference's later steps: Ali
// comes to one day and needs no decision, Jane asks for the panel and a bed.

const PAGE = "/pausecon-uk-2027";
const FORM = `${PAGE}/sign-up`;

type Person = {
  name: string;
  email: string;
  days: PauseConDay[];
  bed: boolean;
  /** For someone who chooses the lobby. */
  address?: string;
  /** Theirs, with the address; SW1A 1AA, which no MP has in the fixtures, unless given. */
  postcode?: string;
  /** The questions about them, for someone who asks for a bed. */
  more?: boolean;
  /** Their answer to the march, which everyone gives: Yes signs them up for it. No unless given. */
  march?: boolean;
};

/**
 * PauseCon as staff have set it up: its five events, which the Luma import
 * copied, and the conference made of them by this flow's staff member, who
 * sees supporters: its staff page.
 */
async function setUp(page: Page, database: string): Promise<string> {
  await importFromLuma(page.request, database, pauseConOnLuma());
  addStaffAccount(database, staffEmail(), WITH_SUPPORTERS);
  return addPauseCon(database, staffEmail());
}

/** The form's page, past the spam check. */
async function openForm(page: Page) {
  await fakeTurnstile(page);
  await page.goto(`${BASE}${FORM}`);
  await hydrated(page);
  await expect(page.getByRole("heading", { level: 1, name: copy.title })).toBeVisible();
}

/** The march's question, as its buttons are named. */
const MARCH = unmarked(copy.march.question);

const yesNo = (page: Page, question: string, answer: boolean) =>
  page
    .getByRole("radiogroup", { name: question })
    .getByRole("radio", { name: answer ? copy.events.yes : copy.events.no })
    .click();

/** An event's switch, by what happens at it, the second line of its words. */
const daySwitch = (page: Page, day: PauseConDay) => page.getByRole("switch", { name: copy.events.day[day].what });

/** Fills the form in for `person`, and leaves the page at its top, the whole form in the frame. */
async function fillIn(page: Page, person: Person) {
  for (const day of person.days) await daySwitch(page, day).check();
  await yesNo(page, copy.events.bed, person.bed);
  await page.getByLabel(copy.about.name).fill(person.name);
  await page.getByLabel(copy.about.email, { exact: true }).fill(person.email);
  await page.getByLabel(copy.about.phone).fill("07700 900123");
  if (person.address) {
    await yesNo(page, copy.lobby.uk, true);
    await page.getByLabel(copy.lobby.postcode).fill(person.postcode ?? "SW1A 1AA");
    await page.getByLabel(copy.lobby.address).fill(person.address);
  }
  await page.getByRole("checkbox", { name: /code of conduct/ }).check();
  if (person.more) {
    await yesNo(page, copy.more.adult, true);
    await page.getByLabel(copy.more.involved).fill("I've flyered with the London group since the summer.");
    await page.getByLabel(copy.more.concerned).fill("Nobody knows how to control what the labs are racing to build.");
    await page.getByLabel(copy.more.why).fill("To meet the others, and to learn to lobby my MP.");
  }
  await yesNo(page, MARCH, person.march ?? false);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await scrollSettled(page);
}

/** Presses the form's button, and waits for what takes the form's place. */
async function send(page: Page) {
  await page.getByRole("button", { name: copy.submit, exact: true }).click();
  await expect(page.getByRole("button", { name: copy.submit, exact: true })).toHaveCount(0);
  await scrollSettled(page);
}

/** The row for `day` on the page after sending. */
const dayLine = (page: Page, day: PauseConDay) =>
  page.getByRole("listitem").filter({ hasText: copy.events.day[day].name });

/** The march's line on the page after sending, for someone who said Yes to it. */
const marchLine = (page: Page) =>
  page.getByRole("listitem").filter({ hasText: partWords(copy.march.question, "march") });

test("Signing up for one day", { tag: "@phone" }, async ({ page, flowDatabase }) => {
  story(
    "PauseCon UK 2027 is five events over four days. Staff have set it up on the staff site, from its events on Luma, and made a campaign for its lobby, whose letter asks an MP to meet their constituents there. Ali opens its page by a link shared when it was PauseCon London 2027, which takes him to its address now. The page says what it is, what happens each day, and how to sign up.",
  );
  const staffPage = await setUp(page, flowDatabase);
  addLobbyCampaign(flowDatabase, staffEmail());
  await page.goto(`${BASE}/pausecon-london-2027`);
  await expect(page).toHaveURL(`${BASE}${PAGE}`);
  await hydrated(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("PauseCon UK 2027");
  await frame(page, "PauseCon's page");

  story(
    "He presses Sign up here. The form is on a page of its own, in numbered parts. It starts with the events, set out as a timetable, each a row with a switch.",
  );
  await fakeTurnstile(page);
  await page.getByRole("link", { name: "Sign up here" }).first().click();
  await expect(page).toHaveURL(`${BASE}${FORM}`);
  await hydrated(page);
  await expect(page.getByRole("button", { name: copy.submit, exact: true })).toBeVisible();
  await frame(page, "The sign-up form");

  story(
    "Ali is coming to the lobby of Parliament on the Tuesday, and needs no bed. Choosing the lobby adds a part of its own, Meeting your MP, which asks whether he lives in the UK. He does, so it asks his postcode, for his MP, and the first line of his address, which his MP's office will want before it answers him. He fills in the rest and agrees to the code of conduct.",
  );
  const ali = { name: "Ali Khan", email: madeUpAddress("Ali Khan", 1), days: ["lobby" as const], bed: false };
  // A test postcode, whose MP the fixtures have, for his letter.
  await fillIn(page, { ...ali, address: "1 High Street", postcode: "ZZ9 9ZZ" });
  await frame(page, "The form, filled in");

  story(
    "He presses Sign up. The site registers him on Luma for the lobby, and Luma emails him its confirmation with a calendar invitation. The window jumps to what takes the form's place: a thank-you, over a row for the event he chose, saying he's registered.",
  );
  await send(page);
  await expect(page.getByRole("heading", { name: copy.done.title })).toBeVisible();
  await expect(dayLine(page, "lobby")).toContainText(copy.done.status.registered);
  await expect(page.getByText(copy.done.bed)).toHaveCount(0);
  await frame(page, "The page after sending");

  story(
    "As he lives in the UK, a card under the thanks asks him to write to his MP now, saying he's coming and asking to meet. Its button opens the lobby's campaign, which staff made on the staff site, with his name, address, postcode and email from the sign-up. It finds his MP at once and opens his letter, from that email.",
  );
  await inView(page.getByRole("heading", { name: copy.done.write.title }));
  await frame(page, "The card asking him to write to his MP");
  await page.getByRole("link", { name: copy.done.write.button }).click();
  await expect(page).toHaveURL(`${BASE}/campaigns/${PAUSECON_LOBBY_CAMPAIGN}/write`);
  await hydrated(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(campaignCopy.write.title);
  await expect(page.getByLabel(campaignCopy.form.emailLabel)).toHaveValue(ali.email);
  await frame(page, "His letter to his MP");

  story(
    "Staff who see supporters open the conference's page. Ali is under its sign-ups, going on the Tuesday, with no bed asked for. The Luma import hasn't run since, so the page says what the form's registration came to.",
  );
  await logInAsStaff(page, BASE, staffEmail());
  await page.goto(`${BASE}${staffPage}`);
  const signups = page.getByRole("region", { name: conferencesCopy.conference.signups.title });
  const row = signups.getByRole("row").filter({ hasText: "Ali Khan" });
  await expect(row.getByRole("img", { name: eventsCopy.event.statuses.approved })).toBeVisible();
  await inView(signups);
  await frame(page, "Ali on the conference's page");
});

test("Luma doesn't take a day", { tag: "@phone" }, async ({ page, flowDatabase }) => {
  story(
    "Sam signs up for the Saturday and the Monday. Luma takes the Saturday, but the call for the Monday fails, as one does now and then, such as when Luma is too busy. His sign-up is kept all the same. The page says the Monday will be registered soon, as the Luma import tries again every few minutes, so it gives him no link to register himself.",
  );
  const staffPage = await setUp(page, flowDatabase);
  await openForm(page);
  await fillIn(page, {
    name: "Sam Jones",
    email: madeUpAddress("luma-fails-on-monday", 2, "example.org"),
    days: ["saturday", "monday"],
    bed: false,
  });
  await send(page);
  await expect(dayLine(page, "saturday")).toContainText(copy.done.status.registered);
  await expect(dayLine(page, "monday")).toContainText(copy.done.status.retrying);
  await expect(page.getByText(copy.done.day.retrying)).toBeVisible();
  await expect(page.getByRole("link", { name: copy.done.onLuma })).toHaveCount(0);
  await frame(page, "The page after sending, with the day still to register");

  story(
    "Staff open the conference's page. Sam's Monday says he isn't on Luma yet. If Luma keeps failing, the import's problem tells them, and they can register him by hand.",
  );
  await logInAsStaff(page, BASE, staffEmail());
  await page.goto(`${BASE}${staffPage}`);
  const signups = page.getByRole("region", { name: conferencesCopy.conference.signups.title });
  await expect(
    signups
      .getByRole("row")
      .filter({ hasText: "Sam Jones" })
      .getByRole("img", { name: conferencesCopy.conference.signups.notOnLumaYet }),
  ).toBeVisible();
  await inView(signups);
  await frame(page, "Sam on the conference's page");
});

test("Asking for the panel and a bed", { tag: "@phone" }, async ({ page, flowDatabase }) => {
  story(
    "Jane wants to come on the Saturday and to the special guest panel on the Sunday evening, and needs a bed. The beds have limited places, so asking for one adds a part of questions about her: whether she's 18 or over, how she's been involved, why she's concerned, and why she wants to come. In the last part, she answers Yes to signing up for the march in March too, which links to its page.",
  );
  const staffPage = await setUp(page, flowDatabase);
  await openForm(page);
  const jane = {
    name: "Jane Smith",
    email: madeUpAddress("Jane Smith", 3),
    days: ["saturday" as const, "panel" as const],
  };
  await fillIn(page, { ...jane, bed: true, more: true, march: true });
  await expect(page.getByRole("link", { name: partWords(copy.march.question, "march") })).toHaveAttribute(
    "href",
    /\/demonstrations\//,
  );
  await expect(page.getByRole("heading", { name: copy.more.title })).toBeVisible();
  await frame(page, "Jane's form, with the questions about her");

  story(
    "She presses Sign up. Luma confirms the Saturday at once. The panel's guests need approval, so Luma holds her place there as waiting, and tells her so. The page says the same for each event, then the march, which she's registered for too. A second card under it says we have her request for accommodation.",
  );
  await send(page);
  await expect(dayLine(page, "saturday")).toContainText(copy.done.status.registered);
  await expect(dayLine(page, "panel")).toContainText(copy.done.status.pending);
  await expect(marchLine(page)).toContainText(copy.done.status.registered);
  await expect(page.getByRole("heading", { name: copy.done.bedTitle })).toBeVisible();
  await expect(page.getByText(copy.done.bed)).toBeVisible();
  await frame(page, "The page after sending");

  story(
    "At the foot of that card, a donation is suggested, which changes nothing about her place. Its button opens Stripe's page in a new window, so this page stays as it is.",
  );
  const donate = page.getByRole("button", { name: copy.done.donate });
  await inView(donate);
  await frame(page, "The suggested donation");

  story(
    "Staff see what she asked for: on the conference's page she waits for approval for the panel, and for a bed. Deciding them is in the flows of PauseCon decisions.",
  );
  await logInAsStaff(page, BASE, staffEmail());
  await page.goto(`${BASE}${staffPage}`);
  const signups = page.getByRole("region", { name: conferencesCopy.conference.signups.title });
  const row = signups.getByRole("row").filter({ hasText: "Jane Smith" });
  await expect(row.getByRole("img", { name: eventsCopy.event.statuses.pending_approval })).toBeVisible();
  await expect(
    row.getByRole("img", { name: conferencesCopy.conference.signups.beds.waiting, exact: true }),
  ).toBeVisible();
  await inView(signups);
  await frame(page, "Jane on the conference's page");

  story(
    "Her name leads to her supporter page, which has her sign-up too: the conference, that her accommodation is waiting, and the events of it she chose, with where she stands for each.",
  );
  await row.getByRole("link", { name: "Jane Smith" }).click();
  await expect(page).toHaveURL(/\/staff\/supporters\/people\/\d+$/);
  const card = page.getByRole("region", { name: conferencesCopy.supporter.title });
  await expect(card.getByRole("link", { name: "PauseCon UK 2027" })).toHaveAttribute("href", staffPage);
  await expect(card).toContainText(conferencesCopy.conference.signups.beds.waiting);
  await expect(card.getByRole("row").filter({ hasText: PAUSECON.panel.name })).toContainText(
    eventsCopy.event.statuses.pending_approval,
  );
  await inView(card);
  await frame(page, "Jane's sign-up on her supporter page");
});

test("Asking for the panel alone", { tag: "@phone" }, async ({ page, flowDatabase }) => {
  story(
    "Noor wants to come to the special guest panel, and needs no bed. The form asks her nothing more about herself. In the last part, everyone is asked whether they'd like to sign up for the march in March, with neither Yes nor No chosen until they pick one. She picks Yes, which signs her up for the march too.",
  );
  await setUp(page, flowDatabase);
  await openForm(page);
  const noor = { name: "Noor Ali", email: madeUpAddress("Noor Ali", 30), days: ["panel" as const] };
  await fillIn(page, { ...noor, bed: false, march: true });
  await expect(page.getByRole("heading", { name: copy.more.title })).toHaveCount(0);
  const march = page.getByRole("region", { name: copy.march.title });
  await expect(
    march.getByRole("radiogroup", { name: MARCH }).getByRole("radio", { name: copy.events.yes }),
  ).toHaveAttribute("aria-checked", "true");
  await inView(march);
  await frame(page, "The march's part, with Yes");

  story(
    "She presses Sign up. Luma holds her place at the panel as waiting for approval, and registers her for the march, which the page lists after the panel.",
  );
  await send(page);
  await expect(dayLine(page, "panel")).toContainText(copy.done.status.pending);
  await expect(marchLine(page)).toContainText(copy.done.status.registered);
  await frame(page, "The page after sending");
});

test("Signing up twice", { tag: "@phone" }, async ({ page, flowDatabase }) => {
  story(
    "Ali has signed up for the Tuesday. Later he decides to come on the Monday too, and fills in the form again with the same email address. A person signs up once, so the page says he already has, and asks him to email us about any change. Nothing new goes to Luma, and his first sign-up stands.",
  );
  await setUp(page, flowDatabase);
  const ali = { name: "Ali Khan", email: madeUpAddress("Ali Khan", 4), bed: false };
  await signUpByForm(page, { ...ali, days: ["lobby"], address: "1 High Street" });
  await openForm(page);
  await fillIn(page, { ...ali, days: ["monday"] });
  await send(page);
  await expect(page.getByRole("heading", { name: copy.already.title })).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: copy.already.email })).toHaveAttribute(
    "href",
    /^mailto:/,
  );
  await frame(page, "The page that says he has already signed up");
});

test("A request is received", { tag: "@phone" }, async ({ page, flowDatabase }) => {
  story(
    "Jane signs up for the panel and asks for a bed. Both wait for staff to decide, so as she signs up the site emails her that we have her request and will reply. Someone who asks for neither gets no email from us, only Luma's confirmations.",
  );
  await setUp(page, flowDatabase);
  const jane = madeUpAddress("Jane Smith", 5);
  await signUpByForm(page, { name: "Jane Smith", email: jane, days: ["panel"], bed: true });
  const email = newestEmailTo(jane)!;
  expect(email.Subject).toBe(conferenceEmailsCopy.requestReceived.subject("PauseCon UK 2027"));
  expect(email.TextBody).toContain(`accommodation and a place at ${PAUSECON.panel.name}`);
  await emailFrame(page, email, "The email Jane gets");
});

test("Under 18", { tag: "@phone" }, async ({ page, flowDatabase }) => {
  story(
    "The beds are for people aged 18 or over. Kit, who is 16, chooses the Saturday, asks for a bed, and answers No to being 18 or over. The form says at once that a bed isn't for them, and how to sign up for the other days.",
  );
  await setUp(page, flowDatabase);
  await openForm(page);
  const kit = { name: "Kit Young", email: madeUpAddress("Kit Young", 6), march: true };
  await fillIn(page, { ...kit, days: ["saturday"], bed: true });
  await yesNo(page, copy.more.adult, false);
  const refusal = page.getByText(copy.more.under18);
  await expect(refusal).toBeVisible();
  await inView(refusal);
  await frame(page, "The form, to someone under 18");

  story(
    "Kit answers No for accommodation. The questions about them go, and the form takes their sign-up for the Saturday.",
  );
  await yesNo(page, copy.events.bed, false);
  await expect(page.getByRole("heading", { name: copy.more.title })).toHaveCount(0);
  await send(page);
  await expect(dayLine(page, "saturday")).toContainText(copy.done.status.registered);
  await frame(page, "The page after sending");
});

test("Answers missing", { tag: "@phone" }, async ({ page, flowDatabase }) => {
  story(
    "Someone presses Sign up before filling the form in. The server checks every answer, and the form says what's missing under each question, and above the button that there are answers to check.",
  );
  await setUp(page, flowDatabase);
  await openForm(page);
  await page.getByRole("button", { name: copy.submit, exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: copy.errors.fix })).toBeVisible();
  await expect(page.getByText(copy.errors.days)).toBeVisible();
  await expect(page.getByText(copy.errors.conduct)).toBeVisible();
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await scrollSettled(page);
  await frame(page, "What's missing, under each question");
});

test("Coming back to the form", { tag: "@phone" }, async ({ page, flowDatabase }) => {
  story(
    "Bea starts the form: she chooses the Sunday's talks and types her name. Then she wants to read about the conference again, so she follows the link above the form back to its page.",
  );
  await setUp(page, flowDatabase);
  await openForm(page);
  await daySwitch(page, "sunday").check();
  await page.getByLabel(copy.about.name).fill("Bea Jones");
  await page.getByRole("link", { name: copy.back }).click();
  await expect(page).toHaveURL(`${BASE}${PAGE}`);
  await hydrated(page);

  story(
    "Down the page, past its opening, a slim bar stays under the site's header with the conference's name, its dates and the way to sign up, so the button is in reach wherever she has read to.",
  );
  await inView(page.getByRole("heading", { name: "Programme" }), { at: "start", below: 160 });
  // The bar's own button, not the opening's above it, which has scrolled away.
  const bar = page.locator("[data-showing=true]").getByRole("link", { name: "Sign up here" });
  await expect(bar).toBeInViewport();
  await frame(page, "PauseCon's page, scrolled, with its bar");

  story(
    "She presses the bar's button. The form has kept what she'd filled in, as it does for as long as the tab is open, until it's sent.",
  );
  await fakeTurnstile(page);
  await bar.click();
  await expect(page).toHaveURL(`${BASE}${FORM}`);
  await hydrated(page);
  await expect(daySwitch(page, "sunday")).toBeChecked();
  await expect(page.getByLabel(copy.about.name)).toHaveValue("Bea Jones");
  await frame(page, "The form, as she left it");
});

test("Sorting the sign-ups", async ({ page, flowDatabase }) => {
  story(
    "Three people have signed up. Staff who see supporters open the conference's page. Its sign-ups are a list like any other on the staff site, newest first, with how many there are over it.",
  );
  const staffPage = await setUp(page, flowDatabase);
  for (const [i, name] of ["Cleo Adams", "Ali Khan", "Bea Jones"].entries())
    await signUpByForm(page, {
      name,
      email: madeUpAddress(name, 7 + i),
      days: ["saturday"],
      bed: false,
      phone: `07700 90031${i}`,
    });
  await logInAsStaff(page, BASE, staffEmail());
  await page.goto(`${BASE}${staffPage}`);
  const signups = page.getByRole("region", { name: conferencesCopy.conference.signups.title });
  const names = () => signups.locator("tbody tr td:first-child");
  await expect(names()).toHaveText(["Bea Jones", "Ali Khan", "Cleo Adams"]);
  await expect(signups.getByRole("heading", { name: conferencesCopy.conference.signups.titled(3) })).toBeVisible();
  await inView(signups);
  await frame(page, "The sign-ups, newest first");

  story("They press the Name heading, and the list is in order of name. Pressing it again would turn it round.");
  await signups.getByRole("link", { name: eventsCopy.event.columns.name, exact: true }).click();
  await expect(page).toHaveURL(/sort=name&dir=asc/);
  await expect(names()).toHaveText(["Ali Khan", "Bea Jones", "Cleo Adams"]);
  await inView(signups);
  await frame(page, "The sign-ups, by name");
});
