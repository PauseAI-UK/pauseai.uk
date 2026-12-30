import { campaigns, copy } from "@/lib/content/pauseai-uk/email-your-mp";
import { exampleCampaigns } from "@/app/(sites)/pauseai-uk/(site)/campaigns/_components/campaigns.examples";
import { runSql } from "@/scripts/fresh-database.mjs";
import { sql } from "../build";
import { lookUpTestMp, openLookup, sentLetterId } from "./letter-steps";
import { bounceLetter, OFFICE_ADDRESS, postReply, sentEmail } from "./letters-inbox-steps";
import { addStaffAccount, EVERYTHING, logIn, openWatching, putOnAll, staffEmail } from "./login-steps";
import { newestEmail } from "./outbox-steps";
import { bouncy, BOUNCY_ADDRESS, inbound, postBounce } from "./postmark-steps";
import { ADMIN, sentTo } from "./staff-inboxes";
import { fakeTurnstile } from "./turnstile-steps";
import { emailFrame } from "./email-frame";
import { BASE, expect, madeUpAddress, frame, story, test } from "./fixtures";
import { inView, openBubble, reload } from "./settle";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import { TEST_MPS } from "@/lib/politicians/test-mps";
import type { Section } from "./report/frames";
import { addRowTo } from "./rows";
import { politiciansCopy } from "@/app/(staff)/staff/_components/politicians/copy";
import { lettersCopy } from "@/app/(staff)/staff/_components/letters/copy";
import { dashboardCopy } from "@/app/(staff)/staff/_components/dashboard/copy";
import { shellCopy } from "@/app/(staff)/staff/_components/shell/copy";
import { emailCopy } from "@/app/(staff)/staff/_components/email/copy";
import { notificationsCopy } from "@/app/(staff)/staff/_components/notifications/copy";
import { campaignsCopy } from "@/app/(staff)/staff/_components/campaigns/copy";
import { asksCopy } from "@/lib/asks/copy";

export const section: Section = { name: "Letters and bounces", part: "Staff pages", order: 100 };

const watching = notificationsCopy.watching;

// Supporters' letters to MPs: the list filtered, by status and by what came
// back to a letter, and a letter that bounces,
// emailing staff and blocking the address until staff unblock it. Each flow
// on its own database.

test("Letters by count", async ({ page, request, flowDatabase }) => {
  story("Jane and Sam write to their MPs. Sam's MP's address bounces his letter.");
  const jane = madeUpAddress("Jane Smith", 11);
  const sam = madeUpAddress("Sam Smith", 12);
  await sentLetterId(page, flowDatabase, jane);
  await bounceLetter(
    request,
    flowDatabase,
    await sentLetterId(page, flowDatabase, sam, bouncy, "Sam Smith"),
    BOUNCY_ADDRESS,
  );

  story("The campaign's page shows Jane's letter sent, and that Sam's didn't reach his MP, as it bounced.");
  await reload(page);
  const janes = page.getByRole("row").filter({ hasText: "Jane Smith" });
  const sams = page.getByRole("row").filter({ hasText: "Sam Smith" });
  await expect(janes).toContainText(lettersCopy.copyStates.tags.sent);
  await expect(sams).toContainText(lettersCopy.copyStates.tags["unreached:bounced"]);
  await frame(page, "The campaign's letters");
  story("The didn't reach count shows only the letter that bounced, and pressed again, all of them.");
  await page.getByRole("link", { name: `1 ${lettersCopy.copyStates.counts.unreached}` }).click();
  await expect(page).toHaveURL(/tab=unreached/);
  await expect(sams).toBeVisible();
  await expect(janes).toHaveCount(0);
  await frame(page, "The letter that didn't reach");

  await page.getByRole("link", { name: campaignsCopy.campaigns.showAll }).click();
  await expect(janes).toBeVisible();
  await expect(sams).toBeVisible();
  await expect(page.getByRole("row").nth(1)).toContainText("Sam Smith");
  await frame(page, "All the letters again");
});

test("Correspondence", async ({ page, flowDatabase }) => {
  story("Jane has written to her MP.");
  await sentLetterId(page, flowDatabase, madeUpAddress("Jane Smith", 13));
  story("A flow's letters can only go to a test MP, and the page leaves those out.");
  await page.goto(`${BASE}/staff/politicians/correspondence`);
  await expect(page.getByText(lettersCopy.allLetters.noneFound)).toBeVisible();
  await frame(page, "No emails, as hers is to a test MP");

  story("With Test politician chosen in MP marked, her letter shows.");
  await page.goto(`${BASE}/staff/politicians/correspondence?flag=test`);
  await expect(page.getByRole("row")).toHaveCount(2);
  await frame(page, "A test MP's emails");

  story(
    "Her MP made a real one, who replied, and a mailing gone to them too: both show, hers as a constituent's, saying it has a reply.",
  );
  runSql(
    flowDatabase,
    `UPDATE politicians SET is_test = false, test_postcode = NULL;
     UPDATE letters SET replied_at = '2026-10-15T10:00:00Z'`,
  );
  const mailing = addRowTo(flowDatabase, "mailings", {
    provider: "gmail",
    title: "A letter about the march",
    airtable_field: "march",
    audience: "politicians",
    state: "sent",
  });
  const letter = addRowTo(flowDatabase, "letters", {
    notable_person_id: sql("(SELECT notable_person_id FROM letters LIMIT 1)"),
    sent_at: "2026-10-14T10:00:00Z",
    kind: "pauseai",
  });
  addRowTo(flowDatabase, "letters_from_pauseai", { id: letter.id, mailing_id: mailing.id });
  await page.goto(`${BASE}/staff/politicians/correspondence`);
  await expect(page.getByRole("row")).toHaveCount(3);
  await expect(
    page
      .getByRole("row")
      .filter({ hasText: lettersCopy.letters.constituent })
      .getByRole("link", { name: staffVocabulary.letterAndReplies(1) }),
  ).toBeVisible();
  await frame(page, "Both emails");

  story("Its Topic heading sorts them by topic, A to Z, so the mailing comes first.");
  await page.getByRole("link", { name: lettersCopy.allLetters.topic, exact: true }).click();
  await expect(page).toHaveURL(/sort=topic&dir=asc/);
  await expect(page.getByRole("row").nth(1)).toContainText("A letter about the march");
  await frame(page, "Sorted by topic");

  story("Filtered to those replied to in the last 30 days, the mailing's letter goes, leaving Jane's.");
  await page.goto(`${BASE}/staff/politicians/correspondence?replied=30`);
  await expect(page.getByRole("row")).toHaveCount(2);
  await expect(page.getByRole("row").nth(1)).toContainText(lettersCopy.letters.constituent);
  await frame(page, "Those replied to");

  story("Its Download menu downloads just those, each row with a link to its page.");
  const menu = await openBubble(page.getByRole("button", { name: staffVocabulary.lists.download }));
  const csv = menu.getByRole("link", { name: staffVocabulary.lists.formats.csv });
  const download = await (await page.request.get(`${BASE}${await csv.getAttribute("href")}`)).text();
  // Her letter, as a constituent's: Correspondence is a Politicians page.
  expect(download).not.toContain("Jane Smith");
  expect(download).not.toContain("A letter about the march");
  expect(download).toMatch(/\/staff\/supporters\/campaigns\/letters\/\d+/);
  await frame(page, "The downloads of those replied to", { window: true });
  await page.keyboard.press("Escape");

  story("The dashboard's supporter emails tile counts only Jane's, and opens only hers.");
  await page.goto(`${BASE}/staff`);
  const tile = page.locator('a[href="/staff/politicians/correspondence?type=campaign&sent=7"]');
  await expect(tile).toContainText(dashboardCopy.home.dashboard.metrics.lettersSent(1));
  await frame(page, "The supporter emails tile");
});

test("Replies to letters", async ({ page, request, flowDatabase }) => {
  story(
    "Jane and Sam write to their MP. The office answers Jane's letter with only an automatic reply, and writes back to Sam.",
  );
  const jane = madeUpAddress("Jane Smith", 15);
  const sam = madeUpAddress("Sam Smith", 16);
  const janesLetter = await sentLetterId(page, flowDatabase, jane);
  const samsLetter = await sentLetterId(page, flowDatabase, sam, undefined, "Sam Smith");
  await postReply(request, flowDatabase, janesLetter, true);
  await postReply(request, flowDatabase, samsLetter);

  story(
    "Sam's letter now has a reply for staff to check, as nobody has dealt with it yet. Jane's is still sent, as an automatic reply isn't a reply, and its tag says one came.",
  );
  await reload(page);
  const janes = page.getByRole("row").filter({ hasText: "Jane Smith" });
  const sams = page.getByRole("row").filter({ hasText: "Sam Smith" });
  await expect(janes).toContainText(lettersCopy.copyStates.tags["sent:auto-reply"]);
  await expect(sams).toContainText(lettersCopy.copyStates.tags.look);
  await frame(page, "The campaign's letters");
  story("The count to check shows Sam's, as an automatic reply doesn't count.");
  await page.getByRole("link", { name: `1 ${lettersCopy.copyStates.counts.look}` }).click();
  await expect(page).toHaveURL(/tab=look/);
  await expect(sams).toBeVisible();
  await expect(janes).toHaveCount(0);
  await frame(page, "The letters with a reply to check");
});

test("A letter's page", async ({ page, flowDatabase }) => {
  story(
    "Jane writes to her MP. On the campaign's page, staff open her letter. She sent it as the campaign drafted it, so its text is folded.",
  );
  const sender = madeUpAddress("Jane Smith", 14);
  await sentLetterId(page, flowDatabase, sender);
  // Its row leads to its page.
  await page
    .getByRole("row")
    .filter({ hasText: "Jane Smith" })
    .getByRole("link", { name: staffVocabulary.theLetter })
    .click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    lettersCopy.letters.oneTitle("Jane Smith", TEST_MPS[0].name),
  );
  const letter = page.getByRole("article");
  await expect(letter).toContainText(sender);
  // Sent as the campaign drafted it, so its text is folded away.
  await expect(letter.getByText(/unchanged/)).toBeVisible();
  // Its text is here, so there's no search for it in Gmail.
  await expect(page.getByRole("button", { name: lettersCopy.findInGmail.copy })).toHaveCount(0);
  await frame(page, "Jane's letter");
  story(
    "The MP has signed the campaign's ask. From the letter's page, staff mark the MP as Signed, with a note of how they know.",
  );

  const ask = page.getByRole("region", { name: lettersCopy.letters.detail.ask });
  await expect(ask.getByRole("link", { name: exampleCampaigns[0].title })).toBeVisible();
  await openBubble(ask.getByRole("button", { name: politiciansCopy.politician.edit }));
  await page.getByRole("radio", { name: asksCopy.statuses.signed }).click();
  const note = page.getByLabel(politiciansCopy.politician.note);
  await note.fill("Signed, says their reply");
  // The clicks and typing scroll their fields into view, after the bubble's own scroll: the frame is of the
  // bubble, its note in the middle of the window.
  await inView(note);
  await frame(page, "Editing the MP's answer", { window: true });
  story("Saved, the letter's tag says the MP answered.");
  await page.getByRole("button", { name: politiciansCopy.politician.save }).click();
  const answered = page.getByText(lettersCopy.copyStates.tags.answered, { exact: true });
  await expect(answered).toBeVisible();
  // The edit form closing shortens the page, and where that leaves the window differs between runs:
  // the frame is of the tag, in the middle of the window.
  await inView(answered);
  await frame(page, "The letter, answered");
});

test("A reply to a letter whose text isn't kept", async ({ page, request, flowDatabase }) => {
  story("A letter from before its text was kept says so on its page. The MP's reply was kept, and shows under it.");
  const id = await sentLetterId(page, flowDatabase, madeUpAddress("Jane Smith", 17));
  runSql(
    flowDatabase,
    `UPDATE letters_from_supporters SET letter = NULL, draft = NULL, draft_approximate = NULL, own_words = NULL,
       proxy_id = NULL, copy_state = NULL, postmark_mailbox = 'old-letter' WHERE id = ${id}`,
  );
  // The MP's reply, to the letter's own address, as Postmark's inbound webhook passes it on.
  const address = "old-letter@letters.pauseai.uk";
  const text = "Thank you for getting in touch. I will raise this at the next opportunity.";
  await inbound(request, address, {
    FromFull: { Email: OFFICE_ADDRESS, Name: "Testy McTestface MP" },
    MessageID: "dora-reply-1",
    TextBody: text,
    RawEmail: [
      `From: Testy McTestface MP <${OFFICE_ADDRESS}>`,
      `To: ${address}`,
      "Subject: Re: Please back a pause",
      "Date: Fri, 16 Oct 2026 13:00:00 +0100",
      "Message-ID: <dora-reply-1@parliament.example>",
      "Content-Type: text/plain; charset=utf-8",
      "",
      text,
    ].join("\r\n"),
  });
  await page.goto(`${BASE}/staff/supporters/campaigns/letters/${id}`);
  await expect(page.getByText(lettersCopy.letterThread.supporterNoText)).toBeVisible();
  await expect(page.getByText("I will raise this at the next opportunity.")).toBeVisible();
  await frame(page, "The letter's page, with the reply");
});

test("A letter bounces", async ({ page, request, flowDatabase }) => {
  story(
    "Jane writes to an MP in a campaign. A staff member who runs the campaign opens it and presses Watch, in its ⋯ menu, so they hear of its letters.",
  );
  const sender = madeUpAddress("Jane Smith", 13);
  const letterId = await sentLetterId(page, flowDatabase, sender, bouncy);
  expect(sentEmail(flowDatabase, letterId, "letter").To).toBe(`"Bouncy McTestface MP" <${BOUNCY_ADDRESS}>`);
  await openWatching(page);
  await page.getByRole("button", { name: watching.start, exact: true }).click();
  await expect(page.getByRole("button", { name: watching.name(true, 1) })).toBeVisible();
  // The list stays open after Watch, or closes as the page refreshes, by how busy the machine is: it's closed and
  // opened afresh, and the pointer stays on its button, as moving away closes it. It's closed by a click beside it,
  // not Escape, which would leave the button ringed as the keyboard's, or not, by when the page refreshed.
  const button = page.getByRole("button", { name: watching.name(true, 1) });
  await page.getByRole("heading", { level: 1 }).click();
  await expect(page.getByText(watching.why["pressed watch"])).toBeHidden();
  const list = await openBubble(button);
  await expect(list.getByText(watching.why["pressed watch"])).toBeVisible();
  await frame(page, "Watching the campaign", { hover: button });
  story(
    "The MP's address bounces Jane's letter. The address is blocked, and the admin, on All for campaigns, gets an email with a link to the MP's page, where the address is changed, as does the campaign's watcher, as the campaign has a letter held for it.",
  );
  await bounceLetter(request, flowDatabase, letterId, BOUNCY_ADDRESS);

  // Sent to this flow's own staff member: other flows bounce letters to the same MP, into the same outbox.
  const alert = newestEmail(
    (email) => sentTo(email, staffEmail()) && email.Subject === emailCopy.addressBlocked.title(bouncy.name),
  );
  expect(alert?.TextBody).toContain(`${BASE}/staff/politicians/people/`);
  expect(sentTo(alert!, ADMIN)).toBe(true);
  await emailFrame(page, alert!, "The email staff get, copied to the campaign's watcher");
  story(
    "Addresses to fix has a strip for it at the top, and lists the address, with the letter that found it out. It waits for the campaign's watcher, so the strip's pill and the sidebar's count beside the page are orange, as theirs.",
  );

  await page.goto(`${BASE}/staff/politicians/addresses-to-fix`);
  const blocked = page.getByRole("table").first().getByRole("row").filter({ hasText: BOUNCY_ADDRESS });
  await expect(blocked.getByRole("link", { name: bouncy.name, exact: true })).toBeVisible();
  await expect(blocked).toContainText(emailCopy.emails.kinds.hard);
  const strip = page.getByRole("list", { name: notificationsCopy.strips.label }).getByRole("listitem");
  await expect(strip).toContainText(emailCopy.addressBlocked.title(bouncy.name));
  await expect(strip.getByText(notificationsCopy.strips.whose.yours(1))).toBeVisible();
  await expect(
    page.getByRole("img", { name: shellCopy.nav.waiting.yours(1), includeHidden: true }).first(),
  ).toBeAttached();
  await frame(page, "Addresses to fix, the address waiting");
  story("The letter leads to its own page, which says it bounced, and links to Jane as a supporter.");

  // The letter, by whom it was to, cut to its first words with the whole in its tip, leads to its own page.
  const letter = blocked.getByRole("link", { name: new RegExp(`^${emailCopy.emails.letterTo}`) });
  await expect(letter).toHaveAccessibleDescription(`${emailCopy.emails.letterTo} ${bouncy.name}`);
  await letter.click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    lettersCopy.letters.oneTitle("Jane Smith", bouncy.name),
  );
  // Who wrote it, leading to them as a supporter; their address is in its history too.
  await expect(page.getByRole("link", { name: `Jane Smith <${sender}>` })).toBeVisible();
  // The letter's own status, in the page's main part.
  await expect(
    page.getByRole("main").getByText(lettersCopy.letters.status.bounced, { exact: true }).first(),
  ).toBeVisible();
  await frame(page, "Jane's letter, bounced");
  story("The button beside the bounce in the letter's history shows what the bounce said.");
  const logged = await openBubble(
    page
      .getByRole("list", { name: lettersCopy.letters.detail.historyTitle })
      .getByRole("listitem")
      .filter({ hasText: new RegExp(`^${lettersCopy.letters.status.bounced}`) })
      // The bounce's own, not that of the notice to Jane under it.
      .getByRole("button")
      .first(),
  );
  await expect(logged).toContainText('"reason"');
  await frame(page, "What the bounce said", { window: true });
  await page.keyboard.press("Escape");
  story("The way back leads to the letter's campaign.");
  await page.getByRole("link", { name: exampleCampaigns[0].title, exact: true }).first().click();
  await expect(page).toHaveURL(`${BASE}/staff/supporters/campaigns/${campaigns[0].slug}`);
});

test("Unblocking an MP's address", async ({ page, request, flowDatabase }) => {
  story(
    "An email to an MP's address bounces, and the address is blocked. On the campaign page, a supporter in that constituency is told. They can still write, and the letter will go once the address works.",
  );
  await postBounce(request);
  await fakeTurnstile(page);
  await openLookup(page, BASE, "ZZ9 9ZH");
  await page.getByRole("button", { name: copy.lookup.button }).click();
  await expect(page.getByRole("heading", { name: bouncy.name })).toBeVisible();
  const unreachable = page.getByText(copy.lookup.unreachable);
  await expect(unreachable).toBeVisible();
  // The letter can still be written: it waits until the address works.
  await expect(page.getByLabel(copy.form.emailLabel)).toBeVisible();
  // The MP's card is under the form: its heading put in the middle of the window, so the frame
  // shows it, wherever the window was. Brought into view only if needed, it stays put when it's in
  // view already, which it is or isn't by where the click left the window.
  await inView(page.getByRole("heading", { name: bouncy.name }));
  await frame(page, "The campaign page, for that MP");
  story(
    "A staff member on All for Addresses to fix logs in. A campaign letter waits for the address, so it's theirs: beside Addresses to fix, the sidebar counts it in orange.",
  );
  addStaffAccount(flowDatabase, staffEmail(), EVERYTHING);
  putOnAll(flowDatabase, ["politicians/addresses-to-fix"]);
  await logIn(page, flowDatabase, EVERYTHING, "/staff");
  await expect(
    page.getByRole("img", { name: shellCopy.nav.waiting.yours(1), includeHidden: true }).first(),
  ).toBeAttached();
  await frame(page, "The dashboard, the address counted in the sidebar");
  story("The politicians list marks the MP's email as blocked.");

  await page.goto(`${BASE}/staff/politicians/people?flag=test`);
  const bouncysRow = page.getByRole("row").filter({ hasText: bouncy.name });
  await expect(bouncysRow).toContainText(politiciansCopy.politicians.emailBlocked);
  await frame(page, "The politicians list");

  story("Addresses to fix has a strip for the address, and lists it, leading to the MP.");
  // The page lists them, and is the way to them.
  await page.goto(`${BASE}/staff/politicians/addresses-to-fix`);
  await expect(page.getByText(emailCopy.addressBlocked.title(bouncy.name))).toBeAttached();
  await frame(page, "Addresses to fix");
  story("The MP's page says letters to them aren't being sent, why, and what to check.");

  await page.getByRole("link", { name: bouncy.name }).click();
  await expect(page.getByRole("heading", { level: 1, name: bouncy.name })).toBeVisible();
  await expect(page.getByRole("region", { name: politiciansCopy.politician.blocked.title })).toBeVisible();
  await frame(page, "The MP's page");
  story("Staff press Unblock with only spaces for the note of why. The form says it needs one.");
  const blockedBox = page.getByRole("region", { name: politiciansCopy.politician.blocked.title });
  await page.getByLabel(emailCopy.emails.note).fill("   ");
  await page.getByRole("button", { name: emailCopy.emails.unblock }).click();
  await expect(blockedBox.getByRole("alert")).toHaveText(emailCopy.unblockRefused.blank);
  // From the top, so the frame is of the whole page, wherever the button left the window.
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await frame(page, "The MP's page, with no note of why");
  story(
    "They check with the MP's office, then unblock the address, with a note. Nothing waits on Addresses to fix any longer, so the sidebar's count goes.",
  );

  await page.getByLabel(emailCopy.emails.note).fill("Checked with their office");
  await page.getByRole("button", { name: emailCopy.emails.unblock }).click();
  await expect(page.getByLabel(emailCopy.emails.note)).not.toBeVisible();
  await expect(page.getByRole("img", { name: shellCopy.nav.waiting.yours(1), includeHidden: true })).toHaveCount(0);
  // The blocked box goes from above where the button was, and where that leaves the window varied
  // between runs: at the top, the frame is of the whole page.
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await frame(page, "The MP's page, unblocked");

  story("The audit log has the unblocking, with the note.");
  await page.goto(`${BASE}/staff/admin/audit-log`);
  // In the entry's details; its JSON, behind its button, has it too.
  await expect(page.getByText("Checked with their office").filter({ visible: true })).toBeVisible();
  await frame(page, "The audit log");
  story("A supporter in that constituency opens the campaign page again.");

  await lookUpTestMp(page, BASE, bouncy);
  await expect(page.getByLabel(copy.form.emailLabel)).toBeVisible();
  await frame(page, "The campaign page, for that MP, again");
});
