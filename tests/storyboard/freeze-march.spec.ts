import { unmarked } from "@/components/ui/Marked";
import type { Page } from "@playwright/test";
import { freezeFormCopy as form, freezeRegisteredCopy } from "@/lib/content/safeai-us/march";
import { importPath } from "@/lib/import-runs";
import { jobTitle } from "@/lib/import-runs-copy";
import { postalCodeNameOf, ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { supportersCopy as supportersWords } from "@/lib/supporters/copy";
import { FORMS } from "@/lib/supporters/forms";
import { importRunsCopy } from "@/lib/import-runs-copy";
import { jobsCopy } from "@/app/(staff)/staff/_components/jobs/copy";
import { supportersCopy } from "@/app/(staff)/staff/_components/supporters/copy";
import { addressOf, expect, frame, story, test } from "./fixtures";
import { logInAsStaff, staffEmail } from "./login-steps";
import { addLumaKeyAt, addStaffAccountAt } from "./organisation-steps";
import type { Section } from "./report/frames";
import { hydrated, inView, openBubble, press, scrollSettled } from "./settle";
import { fakeTurnstile } from "./turnstile-steps";
import { addToLuma } from "@/lib/server/fixtures/flow-luma";
import { lumaEvent } from "../luma-calendar";
import { LUMA_DIR } from "../checkout.mjs";
import { keysCopy } from "@/app/(staff)/staff/_components/keys/copy";

export const section: Section = { name: "March to Freeze AI", part: "Public site", order: 41 };

// The March to Freeze AI's form, at Safe AI Alliance US's own address: it
// keeps each sign-up, which its staff see in their Supporters, and refuses a
// ZIP code that isn't one once the country's are loaded; and once Safe AI Alliance
// US has a Luma key, the Luma import sends Luma a sign-up kept without one.
// Each flow on its own database.

const alliance = ALLIANCE_ORGANISATION;
const copy = supportersCopy.supporters;
/** The import of postal codes' words at Safe AI Alliance US, which call them ZIP codes. */
const zipCodes = jobsCopy.postalCodes(postalCodeNameOf(alliance));

/** The march's page at marchtofreezeai.org, its form in view, filled in as Jane Smith with `zip`. */
async function fillIn(page: Page, zip: string) {
  await fakeTurnstile(page);
  await page.goto(`${addressOf(alliance)}/`);
  await hydrated(page);
  await page.getByLabel(form.name).fill("Jane Smith");
  await page.getByLabel(form.email).fill("jane.smith@example.com");
  await page.getByLabel(form.postcode, { exact: true }).fill(zip);
}

test("Signing up for the March to Freeze AI", { tag: "@phone" }, async ({ page, flowDatabase }) => {
  story(
    "At marchtofreezeai.org, someone fills in the form at the foot of the march's page. It asks for a ZIP code and no city, and under the phone number is a box to tick to get texts, which starts unticked.",
  );
  await fillIn(page, "94103");
  await page.getByRole("textbox", { name: new RegExp(`^${form.phone}\\b`) }).fill("(415) 555-0100");
  const texts = page.getByRole("checkbox", { name: form.consent });
  await expect(texts).not.toBeChecked();
  await texts.check();
  await expect(page.getByLabel(/City/)).toHaveCount(0);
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
    "Someone who works at Safe AI Alliance US opens its Supporters, and Jane is there, with how many events she's registered for, but nothing of letters to MPs, which it hasn't got.",
  );
  addStaffAccountAt(flowDatabase, alliance, staffEmail(), ["supporters"]);
  await logInAsStaff(page, addressOf(alliance), staffEmail(), "/staff/supporters/people");
  await expect(page.getByRole("link", { name: "Jane Smith" })).toBeVisible();
  await expect(page.getByText(supportersWords.supporters.total(1))).toBeVisible();
  await expect(page.getByRole("columnheader", { name: copy.columns.events })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: copy.columns.letters })).toHaveCount(0);
  await frame(page, "Safe AI Alliance US's supporters, with Jane");

  story(
    "Her page says she came by the march's sign-up, and that she's on Updates: by email, as she gave her email, and by text, as she ticked the box. Her number is written as the US writes one.",
  );
  await page.getByRole("link", { name: "Jane Smith" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Jane Smith" })).toBeVisible();
  await expect(page.getByText(FORMS["march-2027-02"].firstCame)).toBeVisible();
  const contact = page.getByRole("region", { name: copy.detail.listsTitle });
  // The row's name, before the same name at the top of its "?" bubble.
  await expect(contact.getByText(copy.filters.lists["updates-events"], { exact: true }).first()).toBeVisible();
  await expect(contact.getByRole("link", { name: "jane.smith@example.com", exact: true })).toBeVisible();
  await expect(contact.getByText(copy.detail.permissions.answers.email.yes)).toBeVisible();
  await expect(contact.getByRole("link", { name: "(415) 555-0100" })).toBeVisible();
  await expect(contact.getByText(copy.detail.permissions.answers.text.yes)).toBeVisible();
  await expect(page.getByRole("region", { name: copy.detail.lettersTitle })).toHaveCount(0);
  await frame(page, "Jane's page");
});

test("How many have registered for the March to Freeze AI", { tag: "@phone" }, async ({ page, flowDatabase }) => {
  story(
    "Once Safe AI Alliance US has a Luma key, the march's page at marchtofreezeai.org says how many have registered on its Luma event, with some of their faces, under the Register now button.",
  );
  addLumaKeyAt(flowDatabase, alliance);
  await page.goto(`${addressOf(alliance)}/`);
  await hydrated(page);
  const hero = page.locator("section").filter({ has: page.getByRole("heading", { level: 1 }) });
  // The fixture event's approved guests.
  const going = "Join 1,234+ people already registered";
  await inView(hero.getByText(going));
  await scrollSettled(page);
  await expect(hero.getByText(going)).toBeInViewport();
  await frame(page, "The count under the buttons", { window: true });

  story("When someone comes back to the page from another tab, it gets the latest count at once.");
  const asked = page.waitForResponse((res) => new URL(res.url()).pathname === "/signups" && res.ok());
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  expect(await (await asked).json()).toEqual({ count: 1234 });
  await expect(hero).toContainText(going);
});

test("Making a QR code at marchtofreezeai.org", { tag: "@phone" }, async ({ page }) => {
  story(
    "A volunteer opens the QR code generator at marchtofreezeai.org. It starts with a code for the march's page, with the Freeze AI logo in the middle.",
  );
  await page.goto(`${addressOf(alliance)}/tools/qr`);
  await hydrated(page);
  await expect(page.getByRole("img", { name: "QR code for https://marchtofreezeai.org" })).toBeVisible();
  await frame(page, "The generator, as it opens");

  story("They want a code for a Luma event, so they type its address and a label to go under the code.");
  await page.getByLabel("Web address").fill("luma.com/safeaialliance");
  await page.getByLabel("Label under the code").fill("Help spread the word");
  await page.evaluate(() => document.fonts.ready);
  await expect(page.getByRole("img", { name: "QR code for https://luma.com/safeaialliance" })).toBeVisible();
  await frame(page, "A code for another address, with a label");

  story("They untick the logo, and the code is drawn without it.");
  const code = page.getByRole("img", { name: /^QR code for/ });
  const withLogo = await code.getAttribute("src");
  await page.getByRole("checkbox", { name: "Freeze AI logo in the middle" }).uncheck();
  await expect(code).not.toHaveAttribute("src", withLogo!);
  await frame(page, "The code without the logo");
});

test("A ZIP code that isn't one", async ({ page, flowDatabase }) => {
  story(
    "An admin at Safe AI Alliance US opens its scheduled jobs. One of them, monthly, imports every ZIP code in the US. They run it now.",
  );
  addStaffAccountAt(flowDatabase, alliance, staffEmail(), ["admin"]);
  await logInAsStaff(page, addressOf(alliance), staffEmail(), "/staff/admin/scheduled-jobs");
  await expect(page.getByRole("heading", { name: jobsCopy.import.monthly })).toBeVisible();
  await page.getByRole("link", { name: jobTitle("import-postal-codes", alliance) }).click();
  await expect(page).toHaveURL(`${addressOf(alliance)}${importPath("import-postal-codes")}`);
  await press(page.getByRole("button", { name: zipCodes.importNow }));
  // The fixture's file: eight ZIP codes, one of them twice.
  await expect(page.getByText(zipCodes.result({ codes: 8, added: 8, changed: 0 }))).toBeVisible();
  await frame(page, "The import of postal codes, run");

  story("Someone then gives the march's form a ZIP code that isn't one. The form asks them to check it.");
  await fillIn(page, "00000");
  await page.getByRole("button", { name: form.submit, exact: true }).click();
  const message = page.locator("form").getByRole("alert");
  await expect(message).toHaveText(form.wrong.postcode.unknown);
  await inView(message);
  await frame(page, "The form's message");

  story("They put it right, and are registered.");
  await page.getByLabel(form.postcode, { exact: true }).fill("94103");
  await page.getByRole("button", { name: form.submit, exact: true }).click();
  await expect(page.getByText(freezeRegisteredCopy.title)).toBeVisible();
  await inView(page.getByText(freezeRegisteredCopy.title));
  await frame(page, "That they're registered");
});

test("Safe AI Alliance US's Luma key, and a sign-up kept till it has one", async ({ page, flowDatabase }) => {
  story(
    "An admin at Safe AI Alliance US opens its Keys. Its Luma card says there's no key yet, so the site can't reach Luma, and neither its API key nor its webhook's secret is set.",
  );
  addStaffAccountAt(flowDatabase, alliance, staffEmail(), ["admin"]);
  // Safe AI Alliance US's calendar has the march alone.
  addToLuma(
    {
      events: [
        lumaEvent("evt-bIbpR6iCtyjwORE", "March to Freeze AI", "2027-03-13T20:00:00Z", { city: "San Francisco" }),
      ],
      alone: true,
    },
    { scope: flowDatabase, dir: LUMA_DIR },
  );
  await logInAsStaff(page, addressOf(alliance), staffEmail(), "/staff/admin/keys");
  const card = page.getByRole("region", { name: new RegExp(`${keysCopy.outside.luma.name}$`) });
  await expect(card.getByText(keysCopy.outside.luma.stands.none)).toBeVisible();
  const apiKey = card.getByRole("listitem").filter({ hasText: keysCopy.keys.luma });
  await expect(apiKey.getByRole("button", { name: keysCopy.paste.paste })).toBeVisible();
  await frame(page, "Its keys, before Luma's");

  story("On Scheduled jobs, Luma's import says it waits for its key, rather than when it runs again.");
  await page.goto(`${addressOf(alliance)}/staff/admin/scheduled-jobs`);
  await expect(page.getByText(jobsCopy.import.waitingForKey)).toBeVisible();
  await frame(page, "Luma's import, waiting for its key");

  story("Its page says so in amber, and that it runs next when its key is set.");
  await page.getByRole("link", { name: importRunsCopy.jobTitles["import-luma"] }).click();
  await expect(page.getByText(jobsCopy.import.nextRunWithKey)).toBeVisible();
  await frame(page, "Luma's import's page, waiting for its key");
  await page.goto(`${addressOf(alliance)}/staff/admin/keys`);

  story(
    "The webhook's secret says how to get it, and a button beside it copies Safe AI Alliance US's own address for Luma to send the webhook to.",
  );
  const help = await openBubble(card.getByRole("button", { name: keysCopy.help.keys["luma-webhook"].name }));
  await expect(help.getByText(unmarked(keysCopy.help.keys["luma-webhook"].steps[0]))).toBeVisible();
  await frame(page, "Where Luma sends its webhook");
  await page.keyboard.press("Escape");
  await expect(help).toHaveCount(0);

  story(
    "Before anyone sets it, Jane signs up on the march's page. She's told she's registered, as the site keeps her sign-up.",
  );
  await fillIn(page, "94103");
  await page.getByRole("button", { name: form.submit, exact: true }).click();
  await expect(page.getByText(freezeRegisteredCopy.title)).toBeVisible();

  story(
    "The admin pastes the calendar's key from Luma, and saves it. The bubble closes, and the card says which calendar the key is for.",
  );
  await page.goto(`${addressOf(alliance)}/staff/admin/keys`);
  const bubble = await openBubble(apiKey.getByRole("button", { name: keysCopy.paste.paste }));
  await bubble.getByLabel(keysCopy.paste.label).fill("key-for-the-alliance");
  await frame(page, "The key, pasted");
  await bubble.getByRole("button", { name: keysCopy.paste.save }).click();
  await expect(card.getByRole("link", { name: "Safe AI Alliance", exact: true })).toBeVisible();
  await expect(card.getByText(/^Pasted by/).first()).toBeVisible();
  await frame(page, "Luma connected");

  story("They follow the card's link to the Luma import, and run it. It adds Jane to the march's event on Luma.");
  await card.getByRole("link", { name: keysCopy.outside.luma.usedBy.job }).click();
  await expect(page).toHaveURL(`${addressOf(alliance)}${importPath("import-luma")}`);
  await press(page.getByRole("button", { name: jobsCopy.luma.importNow }));
  await expect(page.getByText(jobsCopy.luma.registered(1))).toBeVisible();
  await frame(page, "Jane, sent to Luma");
});
