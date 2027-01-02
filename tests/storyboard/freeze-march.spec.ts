import { staffHref } from "@/lib/staff-links";
import { ALLIANCE_HOST, ALLIANCE_ORIGIN } from "@/lib/site-hosts";
import { partWords, unmarked } from "@/lib/marked";
import type { Page } from "@playwright/test";
import {
  freezeChoiceCopy as choice,
  freezeCityCopy as cityWords,
  freezeFormCopy as form,
  freezeRegisteredCopy,
  freezeSignupWords as signups,
} from "@/lib/content/freeze-signups";
import { freezeSite } from "@/lib/content/safeai-us/march";
import { marchPlaceNames as places, marchPlacesCopy } from "@/lib/content/march-places";
import { importPath } from "@/lib/import-runs";
import { jobTitle } from "@/lib/import-runs-copy";
import { postalCodeNameOf, ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { MARCHES } from "@/lib/marches";
import { freezeQr } from "@/lib/content/safeai-us/qr";
import { FORMS } from "@/lib/supporters/forms";
import { importRunsCopy } from "@/lib/import-runs-copy";
import { jobsCopy } from "@/app/(staff)/staff/_components/jobs/copy";
import { supportersCopy } from "@/app/(staff)/staff/_components/supporters/copy";
import { addressOf, BASE, expect, frame, story, test } from "./fixtures";
import { addFilter } from "./list-steps";
import { addStaffAccount, logInAsStaff, staffEmail } from "./login-steps";
import { addLumaKeyAt, addStaffAccountAt } from "./organisation-steps";
import type { Section } from "./report/frames";
import { hydrated, inView, openBubble, press, scrollSettled } from "./settle";
import { openHistory } from "./history-steps";
import { fakeTurnstile } from "./turnstile-steps";
import { addToLuma } from "@/lib/server/fixtures/flow-luma";
import { lumaEvent } from "../luma-calendar";
import { LUMA_DIR } from "../checkout.mjs";
import { keysCopy } from "@/app/(staff)/staff/_components/keys/copy";

export const section: Section = { name: "March to Freeze AI", part: "Public site", order: 41 };

// The March to Freeze AI's form, at its own address and on PauseAI UK's page:
// it keeps each sign-up for the organisation whose it is, whichever page it's
// made on, which that organisation's staff see in their Supporters. It asks
// where someone will march: a sign-up for London's march, or from the UK for
// no march, is PauseAI UK's; one from the US for no march has to have a ZIP
// code, and the form refuses one that isn't one once the country's are
// loaded; one from any other country is March to Freeze AI's, with the city
// they pick, which its staff find them near; and once March to Freeze AI has
// a Luma key, the Luma import sends Luma a sign-up kept without one. Each
// flow on its own database.

const alliance = ALLIANCE_ORGANISATION;
const copy = supportersCopy.supporters;
/** The import of postal codes' words at March to Freeze AI, which call them ZIP codes. */
const zipCodes = jobsCopy.postalCodes(postalCodeNameOf(alliance));

/** The form's ZIP code, on San Francisco's march, where its label says it's optional. */
const zipCode = (page: Page) => page.getByLabel(new RegExp(`^${form.postcode}\\b`));

/** What the country's or city's box lists, without the calling codes, which are options too. */
const listed = (page: Page, options?: { name: string | RegExp }) =>
  page.getByRole("listbox").getByRole("option", options);

/** The march's page, its form in view, filled in as Jane Smith, with no ZIP code. */
async function fillIn(page: Page) {
  await fakeTurnstile(page);
  await page.goto(`${addressOf(alliance)}/`);
  await hydrated(page);
  await page.getByLabel(form.name).fill("Jane Smith");
  await page.getByLabel(form.email).fill("jane.smith@example.com");
}

test("The march's film", { tag: "@phone" }, async ({ page }) => {
  story(
    "Someone scrolls down the march's page to its film, above the logos of the groups marching. It plays by itself, without sound, stops when they scroll away, and carries on when they come back.",
  );
  await page.goto(`${addressOf(alliance)}/`);
  await hydrated(page);
  const film = page.getByLabel(freezeSite.name, { exact: true }).and(page.locator("video"));
  const paused = () => film.evaluate((video: HTMLVideoElement) => video.paused);
  expect(await paused()).toBe(true);
  await inView(film);
  await expect.poll(paused).toBe(false);
  expect(await film.evaluate((video: HTMLVideoElement) => video.muted)).toBe(true);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await expect.poll(paused).toBe(true);
  await inView(film);
  await expect.poll(paused).toBe(false);
  await frame(page, "The film, over the logos of the groups marching");
});

test("Signing up for the March to Freeze AI", { tag: "@phone" }, async ({ page, flowDatabase }) => {
  story(
    `At ${ALLIANCE_HOST}, someone fills in the form at the foot of the march's page. It asks for a ZIP code, which they needn't give and leave out, and under the phone number is a box to tick to get texts, which starts unticked.`,
  );
  addLumaKeyAt(flowDatabase, alliance);
  await fillIn(page);
  await expect(zipCode(page)).toHaveValue("");
  await expect(zipCode(page)).not.toHaveAttribute("required");
  await page.getByRole("textbox", { name: new RegExp(`^${form.phone}\\b`) }).fill("(415) 555-0100");
  const texts = page.getByRole("checkbox", { name: form.consent });
  await expect(texts).not.toBeChecked();
  await texts.check();
  await inView(page.locator("form"), { at: "start" });
  await frame(page, "The form, filled in");

  story("They press Register. The form gives way to a note that they're registered, with the address they gave.");
  await page.getByRole("button", { name: form.submit, exact: true }).click();
  const note = page.locator("[data-focus-first]", { hasText: freezeRegisteredCopy.title });
  await expect(note).toBeFocused();
  await expect(note).toContainText("jane.smith@example.com");
  await expect(page.getByRole("button", { name: form.submit, exact: true })).toHaveCount(0);
  await inView(note);
  await frame(page, "That they're registered");

  story(
    "Someone who works at March to Freeze AI opens its Supporters, and Jane is there, with how many events she's registered for, but nothing of letters to MPs, which it hasn't got.",
  );
  addStaffAccountAt(flowDatabase, alliance, staffEmail(), ["supporters"]);
  await logInAsStaff(page, addressOf(alliance), staffEmail(), staffHref.supporters);
  await expect(page.getByRole("link", { name: "Jane Smith" })).toBeVisible();
  await expect(page.getByText(supportersCopy.supporters.total(1))).toBeVisible();
  await expect(page.getByRole("columnheader", { name: copy.columns.events })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: copy.columns.letters })).toHaveCount(0);
  await frame(page, "March to Freeze AI's supporters, with Jane");

  story(
    "Her page says she came by the march's sign-up, and that she's on Updates: by email, as she gave her email, and by text, as she ticked the box. Her number is written as the US writes one.",
  );
  await page.getByRole("link", { name: "Jane Smith" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Jane Smith" })).toBeVisible();
  await expect(page.getByText(FORMS["march-freeze"].firstCame)).toBeVisible();
  const contact = page.getByRole("region", { name: copy.detail.listsTitle });
  // The row's name, before the same name at the top of its "?" bubble.
  await expect(contact.getByText(copy.filters.lists["updates-events"], { exact: true }).first()).toBeVisible();
  await expect(contact.getByRole("link", { name: "jane.smith@example.com", exact: true })).toBeVisible();
  await expect(contact.getByText(copy.detail.permissions.answers.email.yes)).toBeVisible();
  await expect(contact.getByRole("link", { name: "(415) 555-0100" })).toBeVisible();
  await expect(contact.getByText(copy.detail.permissions.answers.text.yes)).toBeVisible();
  await expect(page.getByRole("region", { name: copy.detail.lettersTitle })).toHaveCount(0);
  await frame(page, "Jane's page");

  story(
    "Jane signs up for New York's march too, on the same form. The history on her page has both sign-ups, and says which city each was for.",
  );
  await chooseWhere(page, places["new-york"]);
  await page.getByLabel(form.name).fill("Jane Smith");
  await page.getByLabel(form.email).fill("jane.smith@example.com");
  await page.getByRole("button", { name: form.submit, exact: true }).click();
  await expect(note).toBeFocused();
  await page.goto(`${addressOf(alliance)}${staffHref.supporters}`);
  await page.getByRole("link", { name: "Jane Smith" }).click();
  await openHistory(page);
  const history = page.getByRole("list", { name: copy.detail.activityTitle });
  for (const id of ["freeze-new-york", "freeze-2027-02"] as const)
    await expect(history).toContainText(copy.detail.lumaFor(copy.detail.luma.added, MARCHES[id].city));
  await inView(history);
  await frame(page, "Jane's history, with each march's city");
});

/** The march's page, with the lozenge named `name` chosen on its form, which starts on San Francisco. */
async function chooseWhere(page: Page, name: string) {
  await fakeTurnstile(page);
  await page.goto(`${addressOf(alliance)}/`);
  await hydrated(page);
  await expect(page.getByRole("radio", { name: places["san-francisco"] })).toBeChecked();
  const lozenge = page.getByRole("radio", { name });
  await expect(lozenge).not.toBeChecked();
  await lozenge.check();
}

test("Signing up for Oslo's march", { tag: "@phone" }, async ({ page }) => {
  story(
    "Kari chooses Oslo. The form asks her name, her email and a phone number she needn't give, starting on Norway's calling code, with a tick for texts, and no ZIP code, and a line by the button says she'll get March to Freeze AI's emails.",
  );
  await fakeTurnstile(page);
  await page.goto(`${addressOf(alliance)}/`);
  await hydrated(page);
  await chooseWhere(page, places.oslo);
  const oslo = signups.oslo.form;
  await expect(page.getByText(signups.oslo.about)).toBeVisible();
  await expect(page.locator("form").getByText(oslo.privacy)).toBeVisible();
  await page.getByLabel(oslo.name).fill("Kari Hansen");
  await page.getByLabel(oslo.email).fill("kari.hansen@example.com");
  await page.getByLabel(new RegExp(`^${oslo.phone}\\b`)).fill("22 12 34 56");
  await page.getByRole("checkbox", { name: oslo.consent }).check();
  await inView(page.locator("form"), { at: "start" });
  await frame(page, "The form, on Oslo, filled in");

  story("She presses Register, and a note says she's registered for Oslo's march.");
  await page.getByRole("button", { name: oslo.submit, exact: true }).click();
  const note = page.locator("[data-focus-first]", { hasText: signups.oslo.done.title });
  await expect(note).toBeFocused();
  await expect(note).toContainText(signups.oslo.done.detail("kari.hansen@example.com"));
  await inView(note);
  await frame(page, "That she's registered for Oslo's march");
});

test("Signing up for London's march at March to Freeze AI", { tag: "@phone" }, async ({ page, flowDatabase }) => {
  story(
    `The top of the page at ${ALLIANCE_HOST} says when the march is, with no place and no time zone, as it's at those times in more than one city, and asks where someone will march, with a button for San Francisco, New York, London, Oslo, Berlin, Munich, Canberra and their own city. San Francisco's is filled in.`,
  );
  await fakeTurnstile(page);
  await page.goto(`${addressOf(alliance)}/`);
  await hydrated(page);
  const hero = page.locator("section").filter({ has: page.getByRole("heading", { level: 1 }) });
  const where = hero.getByRole("group", { name: marchPlacesCopy.where });
  await expect(where.getByRole("link")).toHaveText([
    new RegExp(`^${places["san-francisco"]}`),
    new RegExp(`^${places["new-york"]}`),
    new RegExp(`^${places.london}`),
    new RegExp(`^${places.oslo}`),
    new RegExp(`^${places.berlin}`),
    new RegExp(`^${places.munich}`),
    new RegExp(`^${places.canberra}`),
    new RegExp(`^${places.elsewhere}`),
  ]);
  // Its foot at the window's, as on a phone it's taller than the window.
  await inView(hero, { at: "end" });
  await frame(page, "The top of the page, with where to march", { window: true });

  story(
    "Jane presses London. The page goes down to the form, with London chosen on it. Under its lozenges it says which march that is, and when, with its time zone. It asks what PauseAI UK's own form asks, a postcode she needn't give, and says PauseAI UK keeps her details, with a link to its privacy policy.",
  );
  await where.getByRole("link", { name: places.london }).click();
  await expect(page.getByRole("radio", { name: places.london })).toBeChecked();
  await expect(page.getByRole("radio", { name: places.london })).toBeInViewport();
  await scrollSettled(page);
  const london = signups.london.form;
  await expect(page.getByText(signups.london.about)).toBeVisible();
  await expect(page.locator("form").getByText(london.privacy)).toBeVisible();
  await page.getByLabel(london.name).fill("Jane Smith");
  await page.getByLabel(london.email).fill("jane.smith@example.com");
  await page.getByLabel(new RegExp(`^${london.postcode}\\b`)).fill("NW1 7AA");
  await inView(page.locator("form"), { at: "start" });
  await frame(page, "The form, on London, filled in");

  story("She presses Register, and the form gives way to a note that she's registered for London's march.");
  await page.getByRole("button", { name: london.submit, exact: true }).click();
  const note = page.locator("[data-focus-first]", { hasText: signups.london.done.title });
  await expect(note).toBeFocused();
  await expect(note).toContainText(signups.london.done.detail("jane.smith@example.com"));
  await inView(note);
  await frame(page, "That she's registered for London's march");

  story(
    "Someone who works at PauseAI UK opens its Supporters, and Jane is there, come by the march's sign-up, as if she'd signed up on pauseai.uk.",
  );
  addStaffAccount(flowDatabase, staffEmail(), ["supporters"]);
  await logInAsStaff(page, BASE, staffEmail(), staffHref.supporters);
  await page.getByRole("link", { name: "Jane Smith" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Jane Smith" })).toBeVisible();
  await expect(page.getByText(FORMS["march-freeze"].firstCame)).toBeVisible();
  await frame(page, "Jane's page at PauseAI UK");
});

test("Signing up for San Francisco's march at pauseai.uk", { tag: "@phone" }, async ({ page, flowDatabase }) => {
  story(
    "Ana opens PauseAI UK's page for the march. It asks where she'll march, with London's button filled in, beside San Francisco's, New York's, Oslo's, Berlin's, Munich's, Canberra's and My city's.",
  );
  await fakeTurnstile(page);
  await page.goto(`${BASE}${MARCHES["uk-2027-04"].path}`);
  await hydrated(page);
  const hero = page.locator("section").filter({ has: page.getByRole("heading", { level: 1 }) });
  const where = hero.getByRole("group", { name: marchPlacesCopy.where });
  await expect(where.getByRole("link")).toHaveText([
    new RegExp(`^${places.london}`),
    new RegExp(`^${places["san-francisco"]}`),
    new RegExp(`^${places["new-york"]}`),
    new RegExp(`^${places.oslo}`),
    new RegExp(`^${places.berlin}`),
    new RegExp(`^${places.munich}`),
    new RegExp(`^${places.canberra}`),
    new RegExp(`^${places.elsewhere}`),
  ]);
  await inView(hero, { at: "end" });
  await frame(page, "The top of PauseAI UK's page, with where to march", { window: true });

  story(
    "She presses San Francisco. The page goes down to the form, with San Francisco chosen on it. It asks for a ZIP code, which she needn't give, and says March to Freeze AI keeps her details, with a link to its privacy policy.",
  );
  await where.getByRole("link", { name: places["san-francisco"] }).click();
  await expect(page.getByRole("radio", { name: places["san-francisco"] })).toBeChecked();
  await expect(page.getByRole("radio", { name: places["san-francisco"] })).toBeInViewport();
  await scrollSettled(page);
  await expect(page.locator("form").getByText(form.privacy)).toBeVisible();
  await expect(page.locator("form").getByRole("link", { name: form.privacyLink })).toHaveAttribute(
    "href",
    `${alliance.origin}/privacy`,
  );
  await page.getByLabel(form.name).fill("Ana Lopez");
  await page.getByLabel(form.email).fill("ana.lopez@example.com");
  await zipCode(page).fill("94103");
  await inView(page.locator("form"), { at: "start" });
  await frame(page, "The form, on San Francisco, filled in");

  story("She presses Register, and the form gives way to a note that she's registered for San Francisco's march.");
  await page.getByRole("button", { name: form.submit, exact: true }).click();
  const note = page.locator("[data-focus-first]", { hasText: freezeRegisteredCopy.title });
  await expect(note).toBeFocused();
  await expect(note).toContainText(freezeRegisteredCopy.detail("ana.lopez@example.com"));
  await inView(note);
  await frame(page, "That she's registered for San Francisco's march");

  story(
    `Someone who works at March to Freeze AI opens its Supporters, and Ana is there, as if she'd signed up at ${ALLIANCE_HOST}.`,
  );
  addStaffAccountAt(flowDatabase, alliance, staffEmail(), ["supporters"]);
  await logInAsStaff(page, addressOf(alliance), staffEmail(), staffHref.supporters);
  await page.getByRole("link", { name: "Ana Lopez" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Ana Lopez" })).toBeVisible();
  await expect(page.getByText(FORMS["march-freeze"].firstCame)).toBeVisible();
  await frame(page, "Ana's page at March to Freeze AI");
});

test("My city, at pauseai.uk", { tag: "@phone" }, async ({ page }) => {
  story(
    "Tom opens PauseAI UK's page for the march, and presses My city. The page goes down to the form, with My city chosen on it, and the United Kingdom as the country.",
  );
  await fakeTurnstile(page);
  await page.goto(`${BASE}${MARCHES["uk-2027-04"].path}`);
  await hydrated(page);
  await page.getByRole("link", { name: places.elsewhere }).click();
  await expect(page.getByRole("radio", { name: places.elsewhere })).toBeChecked();
  await scrollSettled(page);
  const country = page.getByRole("combobox", { name: choice.country });
  await expect(country).toHaveValue("United Kingdom");
  await inView(page.locator("form"), { at: "start" });
  await frame(page, "The form, on My city");

  story(
    "He's moving to Hamburg, so he picks Germany. The form asks his city, and lists the ones that match what he types.",
  );
  await country.fill("ger");
  await listed(page, { name: "Germany" }).click();
  const city = page.getByRole("combobox", { name: cityWords.label });
  await city.fill("ham");
  const hamburg = listed(page, { name: /^Hamburg/ });
  await expect(hamburg).toBeVisible();
  await inView(city);
  await frame(page, "Germany's cities that match", { window: true });

  story("He picks Hamburg and sends it, and is told he'll hear when there's a march near him.");
  await hamburg.click();
  const words = signups["elsewhere-world"];
  await page.getByLabel(words.form.name).fill("Tom Brown");
  await page.getByLabel(words.form.email).fill("tom.brown@example.com");
  await page.getByRole("button", { name: words.form.submit, exact: true }).click();
  const note = page.locator("[data-focus-first]", { hasText: words.done.title });
  await expect(note).toBeFocused();
  await inView(note);
  await frame(page, "That he'll be told");
});

test("Somewhere else, in the US", { tag: "@phone" }, async ({ page, flowDatabase }) => {
  story(
    "Ana lives in Phoenix, where there's no march yet. She chooses My city. A heading says there's no march near her yet. The form asks her country, which starts on the United States, then her name, and what San Francisco's asks, but that it has to have her ZIP code, which it says is to know when a march is near her.",
  );
  await chooseWhere(page, places.elsewhere);
  const words = signups["elsewhere-us"];
  await expect(page.getByRole("combobox", { name: choice.country })).toHaveValue("United States");
  await expect(page.getByRole("heading", { level: 3, name: words.title })).toBeVisible();
  await expect(page.getByText(words.form.postcodeHint)).toBeVisible();
  await page.getByLabel(words.form.name).fill("Ana Lopez");
  await page.getByLabel(words.form.email).fill("ana.lopez@example.com");
  await page.getByLabel(words.form.postcode, { exact: true }).fill("85004");
  await inView(page.locator("form"), { at: "start" });
  await frame(page, "The form, on My city, filled in");

  story("She sends it, and the form gives way to a note that she'll hear when there's a march near her.");
  await page.getByRole("button", { name: words.form.submit, exact: true }).click();
  const note = page.locator("[data-focus-first]", { hasText: words.done.title });
  await expect(note).toBeFocused();
  await expect(note).toContainText("ana.lopez@example.com");
  await inView(note);
  await frame(page, "That she'll be told");

  story(
    "Someone who works at March to Freeze AI opens its Supporters. Ana is there, marked as wanting a march nearby, which is not a march sign-up, as she has signed up for none.",
  );
  addStaffAccountAt(flowDatabase, alliance, staffEmail(), ["supporters"]);
  await logInAsStaff(page, addressOf(alliance), staffEmail(), staffHref.supporters);
  const ana = page.getByRole("row").filter({ hasText: "Ana Lopez" });
  await expect(ana).toContainText(supportersCopy.supporters.badges.marchNearby);
  await expect(ana).not.toContainText(supportersCopy.supporters.badges.march);
  await frame(page, "March to Freeze AI's supporters, with Ana");

  story(
    "Activities filters the list to everyone who wants a march nearby, which is how staff find whom to tell when one is set up.",
  );
  await addFilter(page, copy.columns.badges, supportersCopy.supporters.badges.marchNearby);
  await expect(page).toHaveURL(/[?&]activity=marchNearby$/);
  await expect(ana).toBeVisible();
  await frame(page, "Everyone who wants a march nearby");

  story(
    "Her page says she came by asking to be told of a march near her, and that she can be emailed, as she gave her email for that.",
  );
  await page.getByRole("link", { name: "Ana Lopez" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Ana Lopez" })).toBeVisible();
  await expect(page.getByText(FORMS["march-interest"].firstCame)).toBeVisible();
  await expect(page.getByText(supportersCopy.supporters.badges.marchNearby)).toBeVisible();
  await frame(page, "Ana's page");
});

test("Somewhere else, in another country", { tag: "@phone" }, async ({ page, flowDatabase }) => {
  story(
    "Lena lives in Hamburg. She chooses My city, and types the start of her country's name in the country box, which lists the one country that matches.",
  );
  await chooseWhere(page, places.elsewhere);
  const country = page.getByRole("combobox", { name: choice.country });
  await country.fill("ger");
  await expect(listed(page)).toHaveText(["Germany"]);
  await inView(country);
  await frame(page, "The country that matches", { window: true });

  story(
    "She picks Germany. The form now asks her city, in place of a phone number and a ZIP code. She gives her name and email and sends it without her city. The form sends nothing, and asks her to pick her city, with the keys in its box.",
  );
  await listed(page, { name: "Germany" }).click();
  await expect(country).toHaveValue("Germany");
  const words = signups["elsewhere-world"];
  await expect(page.getByLabel(form.phone)).toHaveCount(0);
  await expect(page.getByLabel(form.postcode)).toHaveCount(0);
  await page.getByLabel(words.form.name).fill("Lena Meyer");
  await page.getByLabel(words.form.email).fill("lena.meyer@example.com");
  const city = page.getByRole("combobox", { name: cityWords.label });
  await expect(city).toHaveAttribute("placeholder", cityWords.placeholder("Germany"));
  await page.getByRole("button", { name: words.form.submit, exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: words.form.wrong.city.missing })).toBeVisible();
  await expect(city).toBeFocused();
  await inView(city);
  await frame(page, "Asked to pick her city", { window: true });

  story("She types the start of its name, and the form lists Germany's cities that match, the biggest first.");
  await city.fill("ham");
  const hamburg = listed(page, { name: /^Hamburg/ });
  await expect(hamburg).toBeVisible();
  await expect(listed(page).first()).toHaveText(/^Hamburg/);
  await inView(city);
  await frame(page, "Germany's cities that match", { window: true });

  story(
    "She picks Hamburg, which the form says under the box. There's no box to tick: the line by the button says she'll get March to Freeze AI's emails, and links to its privacy policy.",
  );
  await hamburg.click();
  await expect(city).toHaveValue("Hamburg");
  await expect(page.getByRole("button", { name: cityWords.change })).toBeVisible();
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await expect(page.getByText(words.form.privacy)).toBeVisible();
  await expect(page.getByRole("link", { name: words.form.privacyLink })).toHaveAttribute("href", "/privacy");
  // Its foot at the window's, as what's new is under the city.
  await inView(page.locator("form"), { at: "end" });
  await frame(page, "The form, in Germany, filled in", { window: true });

  story("She sends it, and is told she'll hear when there's a march near her.");
  await page.getByRole("button", { name: words.form.submit, exact: true }).click();
  const note = page.locator("[data-focus-first]", { hasText: words.done.title });
  await expect(note).toBeFocused();
  await expect(note).toContainText("lena.meyer@example.com");
  await inView(note);
  await frame(page, "That she'll be told");

  story(
    "Someone who works at March to Freeze AI opens its Supporters. Lena is there, marked as wanting a march nearby, as anyone who asked from the US is.",
  );
  addStaffAccountAt(flowDatabase, alliance, staffEmail(), ["supporters"]);
  await logInAsStaff(page, addressOf(alliance), staffEmail(), staffHref.supporters);
  const lena = page.getByRole("row").filter({ hasText: "Lena Meyer" });
  await expect(lena).toContainText(supportersCopy.supporters.badges.marchNearby);
  await expect(lena).toContainText("Hamburg");
  await frame(page, "March to Freeze AI's supporters, with Lena");

  story(
    "A march is set up in Hamburg. They filter the list to everyone within 50 miles of it, by Near, which finds a city anywhere by its name and says which it found. Lena is there.",
  );
  await page.goto(`${addressOf(alliance)}${staffHref.supporters}?near=Hamburg&within=50`);
  await expect(page.getByRole("button", { name: /Hamburg,.* Germany/ })).toBeVisible();
  await expect(lena).toBeVisible();
  await frame(page, "Everyone near Hamburg");

  story("Her page says she came by asking to be told of a march near her.");
  await page.getByRole("link", { name: "Lena Meyer" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Lena Meyer" })).toBeVisible();
  await expect(page.getByText(FORMS["march-interest-city"].firstCame)).toBeVisible();
  await frame(page, "Lena's page");
});

test("Somewhere else, in the UK", { tag: "@phone" }, async ({ page, flowDatabase }) => {
  story(
    "Tom lives in Manchester. He chooses My city, and clicks the country, which lists the countries the form takes. He can type to find one, or pick it.",
  );
  await chooseWhere(page, places.elsewhere);
  const country = page.getByRole("combobox", { name: choice.country });
  await country.click();
  await expect(listed(page, { name: "United Kingdom" })).toBeVisible();
  await inView(country);
  await frame(page, "The countries", { window: true });

  story(
    "He picks the United Kingdom. The form now asks what London's march's form asks, but that it has to have his postcode, and says PauseAI UK keeps his details.",
  );
  await listed(page, { name: "United Kingdom" }).click();
  await expect(country).toHaveValue("United Kingdom");
  const words = signups["elsewhere-gb"];
  await expect(page.getByRole("link", { name: words.form.privacyLink })).toBeVisible();
  await page.getByLabel(words.form.name).fill("Tom Brown");
  await page.getByLabel(words.form.email).fill("tom.brown@example.com");
  const postcode = page.getByLabel(words.form.postcode, { exact: true });
  await expect(postcode).toHaveAttribute("required");
  await postcode.fill("M1 1AE");
  await inView(page.locator("form"), { at: "start" });
  await frame(page, "The form, in the United Kingdom, filled in");

  story("He sends it, and is told he'll hear when there's a march near him.");
  await page.getByRole("button", { name: words.form.submit, exact: true }).click();
  const note = page.locator("[data-focus-first]", { hasText: words.done.title });
  await expect(note).toBeFocused();
  await inView(note);
  await frame(page, "That he'll be told");

  story(
    "Someone who works at PauseAI UK opens its Supporters, and Tom is there. His page says he asked to be told of a march near him, and marks him as wanting one nearby, not as a march sign-up.",
  );
  addStaffAccount(flowDatabase, staffEmail(), ["supporters"]);
  await logInAsStaff(page, BASE, staffEmail(), staffHref.supporters);
  await page.getByRole("link", { name: "Tom Brown" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Tom Brown" })).toBeVisible();
  await expect(page.getByText(FORMS["march-interest"].firstCame)).toBeVisible();
  await expect(page.getByText(supportersCopy.supporters.badges.marchNearby)).toBeVisible();
  await expect(page.getByText(supportersCopy.supporters.badges.march, { exact: true })).toHaveCount(0);
  await frame(page, "Tom's page at PauseAI UK");
});

test("A march is moved and renamed on Luma", async ({ page, flowDatabase }) => {
  story(
    `London's march's event is moved on Luma, from 13 March to 10 April, and renamed March for a Pause 2027. Nobody changes the site. The form at ${ALLIANCE_HOST} says the new name, without its year, and the new date under London's lozenge, with the time zone London is in that day.`,
  );
  const london = MARCHES["uk-2027-04"];
  addToLuma(
    {
      pages: {
        [london.lumaEventId]: {
          name: "March for a Pause 2027",
          start_at: "2027-04-10T11:00:00.000Z",
          end_at: "2027-04-10T14:00:00.000Z",
        },
      },
    },
    { scope: flowDatabase, dir: LUMA_DIR },
  );
  await chooseWhere(page, places.london);
  const moved = "March for a Pause, London. Saturday 10th April, 2027, 12:00 PM - 3:00 PM BST.";
  await expect(page.getByText(moved, { exact: true })).toBeVisible();
  await inView(page.locator("form"), { at: "start" });
  await frame(page, "London's line on the form, with its new name and date");

  story(
    "PauseAI UK's page for the march has the new name as its title, in the title's two parts, and in its tab, and says the new date at its top and under On the day.",
  );
  await page.goto(`${BASE}${london.path}`);
  await hydrated(page);
  const title = page.getByRole("heading", { level: 1 });
  await expect(title).toHaveText("March for a Pause");
  await expect(title.locator("span")).toHaveText(["March for", "a Pause"]);
  const hero = page.locator("section").filter({ has: title });
  await expect(hero.getByText("Saturday 10th April, 2027")).toBeVisible();
  await expect(page.locator("#on-the-day").getByText("Saturday 10th April, 2027")).toBeVisible();
  await expect(page).toHaveTitle(/^March for a Pause — Sat 10 Apr 2027/);
  await frame(page, "PauseAI UK's page for the march, with its new name and date", { window: true });
});

test("How many have registered for the March to Freeze AI", { tag: "@phone" }, async ({ page, flowDatabase }) => {
  story(
    `Once March to Freeze AI has a Luma key, the march's page at ${ALLIANCE_HOST} says how many have registered for the march in every city, the Luma events of San Francisco, New York, London, Oslo, Berlin, Munich and Canberra added together, with some of their faces, under the choice of where to march.`,
  );
  addLumaKeyAt(flowDatabase, alliance);
  await page.goto(`${addressOf(alliance)}/`);
  await hydrated(page);
  const hero = page.locator("section").filter({ has: page.getByRole("heading", { level: 1 }) });
  // The fixture's approved guests, 1,234 an event, of every march's event.
  const going = `${marchPlacesCopy.going.before} 8,638+ ${marchPlacesCopy.going.after}`;
  await inView(hero.getByText(going));
  await scrollSettled(page);
  await expect(hero.getByText(going)).toBeInViewport();
  await frame(page, "The count under the choice of where to march", { window: true });

  story("When someone comes back to the page from another tab, it gets the latest count at once.");
  const asked = page.waitForResponse((res) => new URL(res.url()).pathname === "/signups" && res.ok());
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  expect(await (await asked).json()).toEqual({ count: 8638 });
  await expect(hero).toContainText(going);
});

test("Making a QR code at March to Freeze AI", { tag: "@phone" }, async ({ page }) => {
  story(
    `A volunteer opens the QR code generator at ${ALLIANCE_HOST}. It starts with a code for the march's page, with the Freeze AI logo in the middle.`,
  );
  await page.goto(`${addressOf(alliance)}/tools/qr`);
  await hydrated(page);
  await expect(page.getByRole("img", { name: `QR code for ${ALLIANCE_ORIGIN}` })).toBeVisible();
  await frame(page, "The generator, as it opens");

  story("They want a code for a Luma event, so they type its address and a label to go under the code.");
  await page.getByLabel("Web address").fill("luma.com/marchtofreezeai");
  await page.getByLabel("Label under the code").fill("Help spread the word");
  await page.evaluate(() => document.fonts.ready);
  await expect(page.getByRole("img", { name: "QR code for https://luma.com/marchtofreezeai" })).toBeVisible();
  await frame(page, "A code for another address, with a label");

  story("The code is for a flyer, so they choose the logo's blue for print.");
  const code = page.getByRole("img", { name: /^QR code for/ });
  const forScreens = await code.getAttribute("src");
  await page.getByRole("radio", { name: freezeQr.logoColours[1].name }).click();
  await expect(code).not.toHaveAttribute("src", forScreens!);
  await frame(page, "The logo in its blue for print");

  story("The flyer is coloured, so they ask for the code without its white background.");
  const onWhite = await code.getAttribute("src");
  await page.getByRole("radio", { name: "Transparent background" }).click();
  await expect(code).not.toHaveAttribute("src", onWhite!);
  await frame(page, "The code on a transparent background");

  story("They untick the logo, and the code is drawn without it.");
  const withLogo = await code.getAttribute("src");
  await page.getByRole("checkbox", { name: "Freeze AI logo in the middle" }).uncheck();
  await expect(code).not.toHaveAttribute("src", withLogo!);
  await frame(page, "The code without the logo");
});

test("A ZIP code that isn't one", async ({ page, flowDatabase }) => {
  story(
    "An admin at March to Freeze AI opens its scheduled jobs. One of them, monthly, imports every ZIP code in the US. They run it now.",
  );
  addStaffAccountAt(flowDatabase, alliance, staffEmail(), ["admin"]);
  await logInAsStaff(page, addressOf(alliance), staffEmail(), staffHref.scheduledJobs);
  await expect(page.getByRole("heading", { name: jobsCopy.import.monthly })).toBeVisible();
  await page.getByRole("link", { name: jobTitle("import-postal-codes", alliance) }).click();
  await expect(page).toHaveURL(`${addressOf(alliance)}${importPath("import-postal-codes")}`);
  await press(page.getByRole("button", { name: zipCodes.importNow }));
  // The fixture's file: eight ZIP codes, one of them twice.
  await expect(page.getByText(zipCodes.result({ codes: 8, added: 8, changed: 0 }))).toBeVisible();
  await frame(page, "The import of postal codes, run");

  story(
    "Ana, in the US with no march near her, then chooses My city on the march's form, which has to have her ZIP code, and gives one that isn't one. The form asks her to check it.",
  );
  await chooseWhere(page, places.elsewhere);
  const words = signups["elsewhere-us"];
  await page.getByLabel(words.form.name).fill("Ana Lopez");
  await page.getByLabel(words.form.email).fill("ana.lopez@example.com");
  const zip = page.getByLabel(words.form.postcode, { exact: true });
  await expect(zip).toHaveAttribute("required");
  await zip.fill("00000");
  await page.getByRole("button", { name: words.form.submit, exact: true }).click();
  const message = page.locator("form").getByRole("alert");
  await expect(message).toHaveText(words.form.wrong.postcode.unknown);
  await inView(message);
  await frame(page, "The form's message");

  story("She puts it right, and is told she'll hear of a march near her.");
  await zip.fill("94103");
  await page.getByRole("button", { name: words.form.submit, exact: true }).click();
  await expect(page.getByText(words.done.title)).toBeVisible();
  await inView(page.getByText(words.done.title));
  await frame(page, "That she'll be told");
});

test("March to Freeze AI's Luma key, and a sign-up kept till it has one", async ({ page, flowDatabase }) => {
  story(
    "An admin at March to Freeze AI opens its Keys. Its Luma card says there's no key yet, so the site can't reach Luma, and neither its API key nor its webhook's secret is set.",
  );
  addStaffAccountAt(flowDatabase, alliance, staffEmail(), ["admin"]);
  // March to Freeze AI's calendar has the march alone.
  addToLuma(
    {
      events: [
        lumaEvent("evt-bIbpR6iCtyjwORE", "March to Freeze AI", "2027-03-13T20:00:00Z", { city: "San Francisco" }),
      ],
      alone: true,
    },
    { scope: flowDatabase, dir: LUMA_DIR },
  );
  await logInAsStaff(page, addressOf(alliance), staffEmail(), staffHref.keys);
  const card = page.getByRole("region", { name: new RegExp(`${keysCopy.outside.luma.name}$`) });
  await expect(card.getByText(keysCopy.outside.luma.stands.none)).toBeVisible();
  const apiKey = card.getByRole("listitem").filter({ hasText: keysCopy.keys.luma });
  await expect(apiKey.getByRole("button", { name: keysCopy.paste.paste })).toBeVisible();
  await frame(page, "Its keys, before Luma's");

  story("On Scheduled jobs, Luma's import says it waits for its key, rather than when it runs again.");
  await page.goto(`${addressOf(alliance)}${staffHref.scheduledJobs}`);
  await expect(page.getByText(jobsCopy.import.waitingForKey)).toBeVisible();
  await frame(page, "Luma's import, waiting for its key");

  story("Its page says so in amber, and that it runs next when its key is set.");
  await page.getByRole("link", { name: importRunsCopy.jobTitles["import-luma"] }).click();
  await expect(page.getByText(jobsCopy.import.nextRunWithKey)).toBeVisible();
  await frame(page, "Luma's import's page, waiting for its key");
  await page.goto(`${addressOf(alliance)}${staffHref.keys}`);

  story("The webhook's secret says how it's come by: the site sets the webhook up on Luma itself.");
  const help = await openBubble(card.getByRole("button", { name: keysCopy.help.keys["luma-webhook"].name }));
  await expect(help.getByText(unmarked(keysCopy.help.keys["luma-webhook"].steps[0]))).toBeVisible();
  await frame(page, "How Luma's webhook is set up");
  await page.keyboard.press("Escape");
  await expect(help).toHaveCount(0);

  story(
    "Before anyone sets it, Jane signs up on the march's page. She's told she's registered, as the site keeps her sign-up.",
  );
  await fillIn(page);
  await page.getByRole("button", { name: form.submit, exact: true }).click();
  await expect(page.getByText(freezeRegisteredCopy.title)).toBeVisible();

  story(
    "The admin pastes the calendar's key from Luma, and saves it. The bubble closes, and the card says which calendar the key is for, and that it has no webhook to the site yet.",
  );
  await page.goto(`${addressOf(alliance)}${staffHref.keys}`);
  const bubble = await openBubble(apiKey.getByRole("button", { name: keysCopy.paste.paste }));
  await bubble.getByLabel(keysCopy.paste.label).fill("key-for-the-alliance");
  await frame(page, "The key, pasted");
  await bubble.getByRole("button", { name: keysCopy.paste.save }).click();
  await expect(card.getByRole("link", { name: "March to Freeze AI", exact: true })).toBeVisible();
  await expect(card.getByText(/^Pasted by/).first()).toBeVisible();
  await expect(card.getByText(keysCopy.setup.lines["luma-webhook"].none)).toBeVisible();
  await frame(page, "Luma connected, its webhook still to set up");

  story(
    "They press the button on the webhook secret's row. The site adds the webhook on Luma and keeps the secret Luma signs it with, so the card says the webhook is set up, and the row who set it up.",
  );
  await press(card.getByRole("button", { name: keysCopy.help.setUp }));
  await expect(card.getByText(keysCopy.outside.luma.stands.allSet.split("{named}")[1], { exact: false })).toBeVisible();
  await expect(card.getByRole("button", { name: keysCopy.help.setUp })).toHaveCount(0);
  await frame(page, "Luma's webhook, set up by the site");

  story("They follow the card's link to the Luma import, and run it. It adds Jane to the march's event on Luma.");
  await card.getByRole("link", { name: partWords(keysCopy.outside.luma.usedBy, "job") }).click();
  await expect(page).toHaveURL(`${addressOf(alliance)}${importPath("import-luma")}`);
  await press(page.getByRole("button", { name: jobsCopy.luma.importNow }));
  await expect(page.getByText(jobsCopy.luma.registered(1))).toBeVisible();
  await frame(page, "Jane, sent to Luma");
});
