import { createHash } from "node:crypto";
import type { Page } from "@playwright/test";
import { openLettersCopy as staffCopy } from "@/app/(staff)/staff/_components/open-letters/copy";
import { cambridgeLetter as letter } from "@/lib/content/pauseai-uk/open-letters/cambridge";
import { openLetterCopy as copy } from "@/lib/content/pauseai-uk/open-letters/copy";
import { emailFrame } from "./email-frame";
import { BASE, expect, frame, story, test } from "./fixtures";
import { addStaffAccount, logInAsStaff, staffEmail, WITH_SUPPORTERS } from "./login-steps";
import { newestEmailTo } from "./outbox-steps";
import type { Section } from "./report/frames";
import { addRowTo } from "./rows";
import { hydrated, inView, openBubble } from "./settle";
import { fakeTurnstile } from "./turnstile-steps";
import { flowId } from "./flow-id";

export const section: Section = { name: "Open letters", part: "Public site", order: 48 };

// PauseAI Cambridge's open letter to the University: its page and crowd,
// signing it by the link emailed to a university address, and the signature
// on the signer's page on the staff site.

/** Sixty signatures, two in three of them named, so the crowd has a few in every letter. */
function addSignatures(database: string) {
  for (let i = 1; i <= 60; i++) {
    const entry = addRowTo(database, "form_entries", {
      form: letter.form,
      name: `Student ${i}`,
      email: `student${i}@cam.ac.uk`,
      contact_consent: false,
    });
    addRowTo(database, "open_letter_signatures", {
      entry_id: entry.id,
      college: letter.colleges[i % letter.colleges.length],
      show_name: i % 3 > 0,
    });
  }
}

/** Opens the letter's page, its crowd in place. */
async function openLetter(page: Page) {
  await fakeTurnstile(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`${BASE}${letter.path}`);
  await hydrated(page);
  await expect(page.locator("[data-arrived=true]")).toBeVisible();
}

/** Taps along the crowd's middle, a few pixels at a time, until it's on a student who chose to be named. */
async function tapSomeone(page: Page) {
  const crowd = page.locator("[data-arrived=true] canvas");
  await inView(crowd);
  const box = (await crowd.boundingBox())!;
  const card = page.locator("[data-arrived=true] p").filter({ hasText: "Student" });
  for (let y = 0.3; y < 0.9; y += 0.1) {
    for (let x = 0.1; x < 0.9; x += 0.02) {
      const at = { clientX: box.x + box.width * x, clientY: box.y + box.height * y };
      await crowd.dispatchEvent("pointerdown", { ...at, pointerType: "touch" });
      if (await card.isVisible()) return;
    }
  }
  throw new Error("Nobody in the crowd is named");
}

test("Signing the open letter to Cambridge", { tag: "@phone" }, async ({ page, flowDatabase }) => {
  story(
    "PauseAI Cambridge has an open letter asking the University to warn about AI. Sixty people have signed, and each is a student in the crowd that spells out the group's name.",
  );
  addSignatures(flowDatabase);
  await openLetter(page);
  await frame(page, "The letter's page");

  story("Tapping a student, or pointing at them, says whose signature they are.");
  await tapSomeone(page);
  await frame(page, "Whose signature it is", { window: true });

  story("The i beside the email says which addresses count.");
  const bubble = await openBubble(page.getByRole("button", { name: copy.form.domainsHelp }));
  await frame(page, "Which addresses count", { window: true });
  await page.keyboard.press("Escape");
  await expect(bubble).toHaveCount(0);

  story("Jane signs, but gives her own email address, and the form asks for her university one.");
  const email = `js${flowId(6).toLowerCase()}@cam.ac.uk`;
  await page.getByLabel(copy.form.name).fill("Jane Smith");
  await page.getByLabel(copy.form.email(letter.university)).fill("jane.smith@example.com");
  await page.getByRole("combobox", { name: copy.form.college }).selectOption("Newnham");
  await page.getByRole("combobox", { name: copy.form.role }).selectOption("undergraduate");
  await page.getByRole("checkbox", { name: copy.form.showName }).check();
  await page.getByRole("button", { name: copy.form.submit }).click();
  await expect(page.getByText(copy.form.faults.email["not-university"])).toBeVisible();
  await frame(page, "Her own address isn't taken");

  await page.getByLabel(copy.form.email(letter.university)).fill(email);
  await page.getByRole("button", { name: copy.form.submit }).click();
  await expect(page.getByRole("heading", { name: copy.sent.title })).toBeVisible();
  await frame(page, "A link is on its way");
  const sent = newestEmailTo(email)!;
  await emailFrame(page, sent, "The email with her link");

  story("The link opens a page with a button, and her signature counts once she presses it.");
  const path = new RegExp(`${letter.path}/sign/[\\w-]+`).exec(sent.TextBody)![0];
  await page.goto(`${BASE}${path}`);
  await hydrated(page);
  await frame(page, "Confirming her signature");
  await page.getByRole("button", { name: copy.confirm.button }).click();
  await expect(page.getByText(copy.done.body(61))).toBeVisible();
  await frame(page, "Signed");
  await page.getByRole("link", { name: copy.done.back }).click();
  await expect(page.locator("[data-arrived=true]")).toBeVisible();
  await expect(page.getByText(copy.signed(61))).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Jane Smith" })).toBeVisible();
  await inView(page.locator("#signatories"), { at: "start" });
  await frame(page, "Her name among the signatories");

  story("Opened again, the link has done its work.");
  await page.goto(`${BASE}${path}`);
  await expect(page.getByRole("heading", { name: copy.expired.title })).toBeVisible();
  await frame(page, "The link, used");
});

test("A signature on a supporter's page", async ({ page, flowDatabase }) => {
  story("Jane signs from the link in her email.");
  const token = "a-link-we-emailed-jane";
  addRowTo(flowDatabase, "open_letter_requests", {
    token_hash: createHash("sha256").update(token).digest("hex"),
    form: letter.form,
    name: "Jane Smith",
    email: "js123@cam.ac.uk",
    college: "Newnham",
    show_name: true,
    expires_at: "2100-01-01",
  });
  await page.goto(`${BASE}${letter.path}/sign/${token}`);
  await hydrated(page);
  await page.getByRole("button", { name: copy.confirm.button }).click();
  await expect(page.getByText(copy.done.body(1))).toBeVisible();

  story("Staff open her page, and see her college and that her name shows on the letter's page.");
  addStaffAccount(flowDatabase, staffEmail(), WITH_SUPPORTERS);
  await logInAsStaff(page, BASE, staffEmail(), "/staff/supporters/people");
  await page.getByRole("link", { name: "Jane Smith" }).click();
  await expect(page.getByRole("heading", { name: staffCopy.title })).toBeVisible();
  await frame(page, "Her page, with the letter she signed");
});
