import type { Page } from "@playwright/test";
import { treatyFormCopy as form, treatyRegisteredCopy } from "@/lib/content/ai-treaty-now/march";
import { importPath } from "@/lib/import-runs";
import { jobTitle } from "@/lib/import-runs-copy";
import { postalCodeNameOf, TREATY_ORGANISATION } from "@/lib/organisations";
import { supportersCopy as supportersWords } from "@/lib/supporters/copy";
import { FORMS } from "@/lib/supporters/forms";
import { jobsCopy } from "@/app/(staff)/staff/_components/jobs/copy";
import { supportersCopy } from "@/app/(staff)/staff/_components/supporters/copy";
import { BASE, expect, frame, story, test } from "./fixtures";
import { logInAsStaff, staffEmail } from "./login-steps";
import { addStaffAccountAt, visitAs } from "./organisation-steps";
import type { Section } from "./report/frames";
import { hydrated, inView, press } from "./settle";
import { fakeTurnstile } from "./turnstile-steps";

export const section: Section = { name: "March for an AI Treaty", part: "Public site", order: 41 };

// The March for an AI Treaty's form, at AI Treaty Now's own address: it
// keeps each sign-up, which its staff see in their Supporters, and refuses a
// ZIP code that isn't one once the country's are loaded. Each flow on its
// own database.

const treaty = TREATY_ORGANISATION;
const copy = supportersCopy.supporters;
/** The import of postal codes' words at AI Treaty Now, which call them ZIP codes. */
const zipCodes = jobsCopy.postalCodes(postalCodeNameOf(treaty));

/** The march's page at aitreaty.now, its form in view, filled in as Jane Smith with `zip`. */
async function fillIn(page: Page, zip: string) {
  await fakeTurnstile(page);
  await visitAs(page, treaty);
  await page.goto(`${BASE}/`);
  await hydrated(page);
  await page.getByLabel(form.name).fill("Jane Smith");
  await page.getByLabel(form.email).fill("jane.smith@example.com");
  await page.getByLabel(form.postcode, { exact: true }).fill(zip);
}

test("Signing up for the March for an AI Treaty", { tag: "@phone" }, async ({ page, flowDatabase }) => {
  story(
    "At aitreaty.now, someone fills in the form at the foot of the march's page. It asks for a ZIP code and no city, and under the phone number is a box to tick to get texts, which starts unticked.",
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
  const note = page.locator("[data-focus-first]", { hasText: treatyRegisteredCopy.title });
  await expect(note).toBeFocused();
  await expect(note).toContainText("jane.smith@example.com");
  await expect(page.getByRole("button", { name: form.submit, exact: true })).toHaveCount(0);
  await inView(note);
  await frame(page, "That they're registered");

  story(
    "Someone who works at AI Treaty Now opens its Supporters, and Jane is there, with nothing of events, letters to MPs or broadcasts, which it hasn't got.",
  );
  addStaffAccountAt(flowDatabase, treaty, staffEmail(), ["supporters"]);
  await logInAsStaff(page, BASE, staffEmail(), "/staff/supporters/people");
  await expect(page.getByRole("link", { name: "Jane Smith" })).toBeVisible();
  await expect(page.getByText(supportersWords.supporters.total(1))).toBeVisible();
  await expect(page.getByRole("columnheader", { name: copy.columns.events })).toHaveCount(0);
  await expect(page.getByRole("columnheader", { name: copy.columns.letters })).toHaveCount(0);
  await expect(page.getByRole("columnheader", { name: copy.columns.broadcasts })).toHaveCount(0);
  await frame(page, "AI Treaty Now's supporters, with Jane");

  story(
    "Her page says she came by the march's sign-up, and that she can be texted, as she ticked the box. Her number is written as the US writes one.",
  );
  await page.getByRole("link", { name: "Jane Smith" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Jane Smith" })).toBeVisible();
  await expect(page.getByText(FORMS["march-2027-02"].firstCame)).toBeVisible();
  const contact = page.getByRole("region", { name: copy.detail.listsTitle });
  await expect(contact.getByRole("link", { name: "(415) 555-0100" })).toBeVisible();
  await expect(contact.getByText(copy.detail.permissions.answers.text.yes)).toBeVisible();
  await expect(page.getByRole("region", { name: copy.detail.eventsTitle })).toHaveCount(0);
  await expect(page.getByRole("region", { name: copy.detail.lettersTitle })).toHaveCount(0);
  await frame(page, "Jane's page");
});

test("A ZIP code that isn't one", async ({ page, flowDatabase }) => {
  story(
    "An admin at AI Treaty Now opens its scheduled jobs. One of them, monthly, imports every ZIP code in the US. They run it now.",
  );
  addStaffAccountAt(flowDatabase, treaty, staffEmail(), ["admin"]);
  await visitAs(page, treaty);
  await logInAsStaff(page, BASE, staffEmail(), "/staff/admin/scheduled-jobs");
  await expect(page.getByRole("heading", { name: jobsCopy.import.monthly })).toBeVisible();
  await page.getByRole("link", { name: jobTitle("import-postal-codes", treaty) }).click();
  await expect(page).toHaveURL(`${BASE}${importPath("import-postal-codes")}`);
  await press(page.getByRole("button", { name: zipCodes.importNow }));
  // The fixture's file: five ZIP codes, one of them twice.
  await expect(page.getByText(zipCodes.result({ codes: 5, added: 5, changed: 0 }))).toBeVisible();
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
  await expect(page.getByText(treatyRegisteredCopy.title)).toBeVisible();
  await inView(page.getByText(treatyRegisteredCopy.title));
  await frame(page, "That they're registered");
});
