import { staffHref } from "@/lib/staff-links";
import type { Page } from "@playwright/test";
import { copy } from "@/lib/content/pauseai-uk/email-your-mp";
import { TEST_MPS } from "@/lib/politicians/test-mps";
import { runSql } from "@/scripts/fresh-database.mjs";
import { sql } from "../build";
import { fillLetter, letterIdOf, lookUpTestMp, sentLetterId } from "./letter-steps";
import {
  bounceOf,
  deliver,
  LETTERS_INBOX,
  MPS_PROXY,
  OFFICE,
  OFFICE_ADDRESS,
  readInbox,
  runQueue,
  sentEmail,
  sentIds,
  testProxy,
} from "./letters-inbox-steps";
import { logIn, WITH_SUPPORTERS } from "./login-steps";
import { newestEmail, newestEmailTo } from "./outbox-steps";
import { bouncy, BOUNCY_ADDRESS, inbound } from "./postmark-steps";
import { ADMIN, POLICY_INBOX, sentTo } from "./staff-inboxes";
import { fakeTurnstile } from "./turnstile-steps";
import { editor, newParagraphAboveSignOff } from "./editor-steps";
import { inView, scrollSettled } from "./settle";
import { supportersCopy } from "@/app/(staff)/staff/_components/supporters/copy";
import { erasureCopy } from "@/lib/erasure/copy";
import { lettersCopy } from "@/app/(staff)/staff/_components/letters/copy";
import { jobsCopy } from "@/app/(staff)/staff/_components/jobs/copy";
import { emailCopy } from "@/app/(staff)/staff/_components/email/copy";
import { notificationsCopy } from "@/app/(staff)/staff/_components/notifications/copy";

/** As much of Tiptap's editor as a flow drives directly. */
type EditorHandle = {
  state: {
    doc: {
      descendants: (
        visit: (node: { isTextblock: boolean; textContent: string; nodeSize: number }, pos: number) => void,
      ) => void;
    };
  };
  chain: () => { focus: () => { deleteRange: (range: { from: number; to: number }) => { run: () => boolean } } };
};
import { FAILING_DIR } from "../checkout.mjs";
import { failService } from "@/lib/server/fixtures/failing-services";
import { emailFrame } from "./email-frame";
import { BASE, expect, frame, madeUpAddress, story, test } from "./fixtures";
import type { Section } from "./report/frames";
import { addEmailSendTo, addRowTo } from "./rows";
import { everyStrip } from "./strip-steps";

export const section: Section = { name: "Replies to letters", part: "Staff pages", order: 110 };

// Letters to MPs through the letters inbox, and every email both ways: the
// letter from the supporter's proxy, her copy, the MP's office's replies
// relayed to her from the MP's proxy, and her answers relayed back; what
// isn't relayed, and why; bounces; the queue. The letter's history after
// each step. Each flow writes to the test MP from the form, logged in as
// staff to see its page; mail arriving at the letters inbox is read by the
// hourly job, run through its own route.

const history = lettersCopy.letters.detail;
const JANES_PROXY = testProxy("jane.smith");

/** The test MP's office's address in its casework system, which isn't one of the MP's until staff add it. */
const CASEWORK_ADDRESS = "testy.mctestface.mp@casework.example";

/** The test MP's words in their reply: made up, but as long and as formal as a real one. */
const MP_REPLY = `Dear Jane,\r
\r
Thank you for writing to me about the risks from frontier AI, and for sending the open letter.\r
\r
I share many of your concerns. I have passed your letter to the Secretary of State for Science, Innovation and Technology, and I will write to you again when I have a reply.\r
\r
Yours sincerely,\r
\r
Testy McTestface MP\r
`;

/** The letter's page, with its history's entries, the newest first. */
async function openLetter(page: Page, id: string | number) {
  await page.goto(`${BASE}${staffHref.supporterLetter(id)}`);
  const list = page.getByRole("list", { name: history.historyTitle });
  await expect(list).toBeVisible();
  // Its entries, not a reply's relay, which is a list inside its reply's.
  return list.locator(":scope > li");
}

/** Writes to the test MP as Jane, at `sender`, from the form, then logs in as staff; gives the letter's ID. */
async function writeLetter(page: Page, database: string, sender: string): Promise<string> {
  return sentLetterId(page, database, sender);
}

test("Jane writes to her MP", async ({ page, flowDatabase }) => {
  story(
    "Jane writes to her MP from the campaign page. Her letter goes from the letters inbox, from a proxy address of her own, so the MP's reply comes back to us.",
  );
  const sender = madeUpAddress("Jane Smith", 31);
  const id = await writeLetter(page, flowDatabase, sender);
  story(
    "Jane gets a copy, from her proxy address, addressed to her. If she replies to it, her reply reaches the MP through us too.",
  );
  const copied = sentEmail(flowDatabase, id, "letter-copy");
  expect(copied.To).toBe(`"Jane Smith" <${sender}>`);
  expect(copied.Bcc).toBeUndefined();
  expect(copied.ReplyTo).toBe(`"Testy McTestface MP (via PauseAI)" <${MPS_PROXY}>`);
  await emailFrame(page, copied, "Jane's copy of her letter");
  story(
    "Staff open the letter. Its history says Gmail sent it, with her copy under it. Jane didn't change the campaign's letter, so it's folded.",
  );
  const entries = await openLetter(page, id);
  // Sent, by Gmail, with her copy under it.
  await expect(entries).toHaveCount(1);
  await expect(entries.first()).toContainText(lettersCopy.letters.backends.gmail);
  await expect(entries.first()).toContainText(`${history.fields.to}${OFFICE_ADDRESS}`);
  await expect(entries.first()).toContainText(lettersCopy.letters.status.copy_sent);
  await expect(page.getByRole("article").getByText(/unchanged/)).toBeVisible();
  await frame(page, "The letter's page");
});

test("The MP replies, and Jane answers", async ({ page, request, flowDatabase }) => {
  const sender = madeUpAddress("Jane Smith", 32);
  const id = await writeLetter(page, flowDatabase, sender);
  story(
    "The MP's office replies to Jane's proxy address. Within the hour the letters inbox is read, and the reply is relayed to Jane exactly as the office wrote it, from the MP's proxy address, in the thread of her copy.",
  );

  deliver(flowDatabase, { from: OFFICE, to: JANES_PROXY, cc: "caseworker@parliament.example", text: MP_REPLY });
  expect(await readInbox(request)).toMatchObject({ replies: 1, relayed: 1, notUnderstood: [] });
  const toJane = sentEmail(flowDatabase, id, "relay");
  expect(toJane.To).toBe(`"Jane Smith" <${sender}>`);
  expect(toJane.From).toBe(`"Testy McTestface MP (via PauseAI)" <${MPS_PROXY}>`);
  expect(toJane.Cc).toBeUndefined();
  expect(toJane.InReplyTo).toBe(`<${sentIds(flowDatabase, id, "letter-copy")[0]}>`);
  expect(toJane.TextBody).toBe(MP_REPLY.replace(/\r/g, ""));
  await emailFrame(page, toJane, "The MP's reply, as Jane gets it");
  story("Jane answers. Her answer is relayed to the MP the same way, as a reply to her letter.");

  deliver(flowDatabase, {
    from: `"Jane Smith" <${sender}>`,
    to: MPS_PROXY,
    subject: "Re: Re: Request to co-sign letter on frontier AI risks",
    inReplyTo: toJane.MessageId!.slice(1, -1),
    text: "Dear Mr McTestface,\r\n\r\nThank you. I'd be glad to meet at one of your surgeries.\r\n\r\nJane Smith\r\n",
  });
  expect(await readInbox(request)).toMatchObject({ replies: 1, relayed: 1 });
  const toMp = sentEmail(flowDatabase, id, "relay");
  expect(toMp.To).toBe(`"Testy McTestface MP" <${OFFICE_ADDRESS}>`);
  expect(toMp.From).toBe(`"Jane Smith (via PauseAI)" <${JANES_PROXY}>`);
  expect(toMp.InReplyTo).toBe(`<${sentIds(flowDatabase, id, "letter")[0]}>`);
  await emailFrame(page, toMp, "Jane's answer, as the office gets it");
  story(
    "The letter's page shows the letter, the reply and her answer. The reply shows the caseworker the office copied in, though Jane's copy didn't.",
  );

  const entries = await openLetter(page, id);
  await expect(entries.first()).toContainText(lettersCopy.letters.status.relayed);
  await expect(entries.nth(1)).toContainText(lettersCopy.letters.status.replied);
  await expect(page.getByRole("article")).toHaveCount(3);
  await expect(page.getByRole("article").nth(1)).toContainText("caseworker@parliament.example");
  await frame(page, "The letter's page");
});

test("A reply with an attachment", async ({ page, request, flowDatabase }) => {
  const sender = madeUpAddress("Jane Smith", 33);
  const id = await writeLetter(page, flowDatabase, sender);
  story(
    "The MP's office replies with a formatted email and a briefing attached as a PDF. Jane gets it exactly as they sent it.",
  );
  const pdf = Buffer.from("%PDF-1.4\n% A briefing\n").toString("base64");
  deliver(
    flowDatabase,
    [
      `Authentication-Results: mx.google.com; dkim=pass header.i=@parliament.example; dmarc=pass header.from=parliament.example`,
      `From: ${OFFICE}`,
      `To: ${JANES_PROXY}`,
      "Subject: Re: Please back a pause on frontier AI",
      "Date: Fri, 16 Oct 2026 13:00:00 +0100",
      "Message-ID: <html-reply@parliament.example>",
      "MIME-Version: 1.0",
      'Content-Type: multipart/mixed; boundary="mixed"',
      "",
      "--mixed",
      'Content-Type: multipart/alternative; boundary="alt"',
      "",
      "--alt",
      "Content-Type: text/plain; charset=utf-8",
      "",
      "Dear Jane, thank you. My briefing on AI is attached.",
      "--alt",
      "Content-Type: text/html; charset=utf-8",
      "",
      "<p>Dear Jane,</p><p>Thank you. <strong>My briefing on AI</strong> is attached.</p>",
      "--alt--",
      "--mixed",
      'Content-Type: application/pdf; name="briefing.pdf"',
      'Content-Disposition: attachment; filename="briefing.pdf"',
      "Content-Transfer-Encoding: base64",
      "",
      pdf,
      "--mixed--",
      "",
    ].join("\r\n"),
  );
  await readInbox(request);
  const relayed = sentEmail(flowDatabase, id, "relay");
  expect(relayed.HtmlBody).toContain("<strong>My briefing on AI</strong>");
  expect(relayed.Attachments).toEqual([{ Name: "briefing.pdf", ContentType: "application/pdf", Content: pdf }]);
  await emailFrame(page, relayed, "The reply, as Jane gets it");
});

test("Automatic replies", async ({ page, request, flowDatabase }) => {
  const sender = madeUpAddress("Jane Smith", 34);
  const id = await writeLetter(page, flowDatabase, sender);
  story("The MP's office acknowledges Jane's letter automatically. That's relayed to her like any reply.");
  const acknowledgement =
    "Thank you for contacting me. Please take this reply as confirmation that your email has been received.\r\n";
  deliver(flowDatabase, {
    from: OFFICE,
    to: JANES_PROXY,
    subject: "Automatic reply: Please back a pause",
    text: [
      acknowledgement,
      "I receive a very large volume of correspondence, and priority is given to constituents.\r\n",
      "If your matter is urgent, please call my constituency office.\r\n",
    ].join("\r\n"),
  });
  await readInbox(request);
  await emailFrame(page, sentEmail(flowDatabase, id, "relay"), "The acknowledgement, as Jane gets it");
  story(
    "Jane is away, and her out-of-office answers it. That's relayed to the MP still marked as automatic, so the office's system knows not to answer it.",
  );
  deliver(flowDatabase, {
    from: sender,
    to: MPS_PROXY,
    subject: "Out of office",
    headers: ["Auto-Submitted: auto-replied"],
    text: "I'm away until Monday.\r\n",
  });
  await readInbox(request);
  const ooo = sentEmail(flowDatabase, id, "relay");
  expect(ooo.AutoSubmitted).toBe("auto-replied");
  await emailFrame(page, ooo, "Jane's out-of-office, as the office gets it");
  story(
    "For this test, the office's system is made to misbehave and answer anyway, again and again, as a buggy one might. A letter relays at most five emails an hour, so the last is kept in the letters inbox, and staff get an email about it.",
  );

  // Two responders answering each other: the letter's relays stop at its cap, five in an hour.
  for (let i = 0; i < 4; i++) {
    deliver(flowDatabase, {
      from: OFFICE,
      to: JANES_PROXY,
      subject: "Automatic reply: Out of office",
      text: acknowledgement,
    });
  }
  const line = await readInbox(request);
  expect(line).toMatchObject({ relayed: 3, notUnderstood: [expect.objectContaining({ reason: "over_cap" })] });
  const alert = newestEmail(
    (email) => sentTo(email, ADMIN) && email.Subject === `${lettersCopy.lettersInbox.alert.title(LETTERS_INBOX)} (1)`,
  )!;
  expect(alert.TextBody).toContain(lettersCopy.lettersInbox.reasons.over_cap);
  await emailFrame(page, alert, "The email staff get");
  story("The letter's history says the last one wasn't relayed, and why.");
  const entries = await openLetter(page, id);
  await expect(entries.first()).toContainText(lettersCopy.letters.status.not_relayed);
  await expect(entries.first()).toContainText(history.reasons.over_cap!);
  await frame(page, "The letter's history");
  story(
    "In the letter and its replies, each automatic reply of more than a paragraph is folded to its first, as the rest is rarely worth reading.",
  );
  const folded = page.getByRole("article", { name: "Automatic reply: Please back a pause" });
  const fold = folded.getByText(lettersCopy.letterThread.autoInFull);
  await inView(fold);
  await expect(folded.getByText("constituency office")).toBeHidden();
  await frame(page, "The acknowledgement, folded");
  story("A click unfolds it.");
  await fold.click();
  await expect(folded.getByText("constituency office")).toBeVisible();
  await frame(page, "The acknowledgement, unfolded");
});

test("Emails that aren't relayed", async ({ page, request, flowDatabase }) => {
  const sender = madeUpAddress("Jane Smith", 35);
  await writeLetter(page, flowDatabase, sender);
  story(
    "Three emails arrive at proxy addresses: one to Jane from a stranger, one that says it's from the MP's office but fails Gmail's checks, and spam. None of them is relayed.",
  );
  story(
    "Staff get one email about the first two, with a link to each in Gmail, so someone can decide what to do. Spam stays in Gmail's spam folder.",
  );
  deliver(flowDatabase, { from: '"A Stranger" <stranger@example.com>', to: JANES_PROXY, subject: "Hello Jane" });
  deliver(flowDatabase, {
    from: OFFICE,
    to: JANES_PROXY,
    subject: "Re: Please back a pause",
    auth: "spf=fail smtp.mailfrom=elsewhere.example; dmarc=fail (p=REJECT) header.from=parliament.example",
  });
  deliver(flowDatabase, { from: "offers@example.net", to: testProxy("guessed.name"), subject: "You've won" }, true);
  const line = await readInbox(request);
  expect(line).toMatchObject({ relayed: 0, spam: 1 });
  expect((line.notUnderstood as { reason: string }[]).map((m) => m.reason)).toEqual(["stranger", "not_verified"]);
  expect(sentIds(flowDatabase, letterIdOf(flowDatabase, sender), "relay")).toEqual([]);
  const alert = newestEmail(
    (email) => sentTo(email, ADMIN) && email.Subject === `${lettersCopy.lettersInbox.alert.title(LETTERS_INBOX)} (2)`,
  )!;
  await emailFrame(page, alert, "The email staff get");
  story("On the Gmail import's page, that run had problems, and lists the two emails.");
  await page.goto(`${BASE}${staffHref.scheduledJob("gmail")}`);
  await expect(page.getByText(jobsCopy.runs.status.problems, { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: lettersCopy.lettersInbox.openInGmail })).toHaveCount(2);
  await frame(page, "The Gmail import's runs");
  story(
    "Correspondence says so too, in a red strip listing the two, each with its link in Gmail, counted beside the page in the sidebar. It's news, so once someone has dealt with the two in Gmail, Dismiss ends it, for everyone.",
  );
  await page.goto(`${BASE}${staffHref.correspondence}`);
  const strip = (await everyStrip(page)).filter({ hasText: lettersCopy.lettersInbox.alert.title(LETTERS_INBOX) });
  await expect(strip).toBeVisible();
  await expect(strip.getByRole("link", { name: lettersCopy.lettersInbox.openInGmail })).toHaveCount(2);
  await frame(page, "Correspondence, with the news");
  await strip.getByRole("button", { name: notificationsCopy.strips.dismiss }).click();
  await expect(strip).toHaveCount(0);
  await frame(page, "Correspondence, dismissed");
});

test("The MP's office writes from an address we don't know", async ({ page, request, flowDatabase }) => {
  const sender = madeUpAddress("Jane Smith", 37);
  const id = await writeLetter(page, flowDatabase, sender);
  story(
    "The MP's office answers Jane from its casework system's address, which isn't one of the MP's. It's from a stranger, as far as the site can tell, so it isn't relayed, and Correspondence lists it in a red strip.",
  );
  deliver(flowDatabase, {
    from: `"Testy McTestface MP" <${CASEWORK_ADDRESS}>`,
    to: JANES_PROXY,
    subject: "Re: Please back a pause (Case Ref: TM12345)",
    text: MP_REPLY,
  });
  const line = await readInbox(request);
  expect((line.notUnderstood as { reason: string }[]).map((m) => m.reason)).toEqual(["stranger"]);
  await page.goto(`${BASE}${staffHref.correspondence}`);
  const strip = (await everyStrip(page)).filter({ hasText: lettersCopy.lettersInbox.alert.title(LETTERS_INBOX) });
  const readAgain = strip.getByRole("button", { name: lettersCopy.lettersInbox.readAgain.button });
  await expect(readAgain).toBeVisible();
  await frame(page, "Correspondence, with the email");
  story("Read again now reads it the same way, and says so beside the button.");
  await readAgain.click();
  await expect(strip.getByText(lettersCopy.lettersInbox.readAgain.refusals.stranger)).toBeVisible();
  await frame(page, "Still not understood");
  story(
    "Staff add the casework address to the MP's linked addresses, as “A politician's own address” shows, then press Read again. The email is relayed to Jane in the thread of her copy, and its line goes, with the strip, as it was the only one.",
  );
  runSql(
    flowDatabase,
    `INSERT INTO politician_addresses (address, notable_person_id, source, added_by)
     SELECT '${CASEWORK_ADDRESS}', id, 'staff', '${ADMIN}' FROM notable_people WHERE email_lower = '${OFFICE_ADDRESS}'`,
  );
  await readAgain.click();
  await expect(strip).toHaveCount(0);
  await frame(page, "Correspondence, relayed");
  const toJane = sentEmail(flowDatabase, id, "relay");
  expect(toJane.To).toBe(`"Jane Smith" <${sender}>`);
  expect(toJane.InReplyTo).toBe(`<${sentIds(flowDatabase, id, "letter-copy")[0]}>`);
  await emailFrame(page, toJane, "The reply, as Jane gets it");
});

test("Jane's letter bounces", async ({ page, request, flowDatabase }) => {
  story("Jane writes to an MP whose address bounces her letter. The address is blocked, and staff get an email.");
  const sender = madeUpAddress("Jane Smith", 36);
  const id = await sentLetterId(page, flowDatabase, sender, bouncy);
  deliver(flowDatabase, bounceOf(sentIds(flowDatabase, id, "letter")[0], BOUNCY_ADDRESS));
  expect(await readInbox(request)).toMatchObject({ bounces: 1, notUnderstood: [] });
  const alert = newestEmail(
    (email) => sentTo(email, ADMIN) && email.Subject === emailCopy.addressBlocked.title(bouncy.name),
  )!;
  await emailFrame(page, alert, "The email staff get");
  story("Jane is told, in the thread of her copy, that her letter hasn't reached her MP.");
  const notice = sentEmail(flowDatabase, id, "supporter-notice");
  expect(notice.TextBody).toBe(copy.notices.bounced(bouncy.name));
  expect(notice.From).toBe(`"PauseAI" <${LETTERS_INBOX}>`);
  await emailFrame(page, notice, "The email Jane gets");
  story(
    "Staff check the address with the MP's office, then unblock it, from Addresses to fix, with a note. The letter goes again, and Jane is told.",
  );

  await page.goto(`${BASE}${staffHref.addressesToFix}`);
  await page.getByRole("link", { name: bouncy.name, exact: true }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: bouncy.name })).toBeVisible();
  await page.getByLabel(emailCopy.emails.note).fill("Their office gave us the right address");
  await page.getByRole("button", { name: emailCopy.emails.unblock }).click();
  await expect(page.getByLabel(emailCopy.emails.note)).not.toBeVisible();
  // It went again, and Jane is told.
  expect(sentIds(flowDatabase, id, "letter")).toHaveLength(2);
  const resent = sentEmail(flowDatabase, id, "supporter-notice");
  expect(resent.TextBody).toBe(copy.notices.resent(bouncy.name));
  await emailFrame(page, resent, "The second email Jane gets");
  story("The letter's history shows each step.");
  const entries = await openLetter(page, id);
  await expect(entries.first()).toContainText(lettersCopy.letters.status.notice);
  await expect(entries.filter({ hasText: new RegExp(`^${lettersCopy.letters.status.bounced}`) })).toBeVisible();
  await frame(page, "The letter's history");
});

test("A bounced letter isn't sent after a week", async ({ page, request, flowDatabase }) => {
  story(
    "Jane's letter bounces, and she's told it will go again once her MP's address works. A week after she wrote, the address still doesn't. Within the hour, Jane is told her letter wasn't sent, and won't be.",
  );
  const sender = madeUpAddress("Jane Smith", 45);
  const id = await sentLetterId(page, flowDatabase, sender, bouncy);
  deliver(flowDatabase, bounceOf(sentIds(flowDatabase, id, "letter")[0], BOUNCY_ADDRESS));
  expect(await readInbox(request)).toMatchObject({ bounces: 1, notUnderstood: [] });
  runSql(flowDatabase, `UPDATE letters SET created_at = now() - interval '8 days' WHERE id = ${id}`);
  await runQueue(request);
  const notice = sentEmail(flowDatabase, id, "supporter-notice");
  expect(notice.TextBody).toBe(copy.notices.notResent(bouncy.name));
  await emailFrame(page, notice, "The second email Jane gets");
  story("Later, staff unblock the address. Her letter doesn't go to the MP, and its history says what Jane was told.");

  await page.goto(`${BASE}${staffHref.addressesToFix}`);
  await page.getByRole("link", { name: bouncy.name, exact: true }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: bouncy.name })).toBeVisible();
  await page.getByLabel(emailCopy.emails.note).fill("Their office gave us the right address");
  await page.getByRole("button", { name: emailCopy.emails.unblock }).click();
  await expect(page.getByLabel(emailCopy.emails.note)).not.toBeVisible();
  expect(sentIds(flowDatabase, id, "letter")).toHaveLength(1);
  const entries = await openLetter(page, id);
  await expect(entries.first()).toContainText(history.notices.notResent!);
  await frame(page, "The letter's history");
});

test("Jane's address bounces", async ({ page, request, flowDatabase }) => {
  story(
    "Jane's copy of her letter bounces, so her address is blocked. When the MP replies, the reply is kept but not sent to her, in case staff unblock her address, and the letter's history says why.",
  );
  const sender = madeUpAddress("Jane Smith", 37);
  const id = await writeLetter(page, flowDatabase, sender);
  deliver(flowDatabase, bounceOf(sentIds(flowDatabase, id, "letter-copy")[0], sender));
  await readInbox(request);
  deliver(flowDatabase, { from: OFFICE, to: JANES_PROXY, text: MP_REPLY });
  expect(await readInbox(request)).toMatchObject({ replies: 1, relayed: 1 });
  expect(sentIds(flowDatabase, id, "relay")).toEqual([]);
  const entries = await openLetter(page, id);
  await expect(entries.first()).toContainText(lettersCopy.letters.status.relay_held);
  await expect(entries.first()).toContainText(history.reasons.blocked!);
  await expect(page.getByText(lettersCopy.letters.status.copy_bounced)).toBeVisible();
  await frame(page, "The letter's history");

  story(
    "A day on, the reply is still held, as nobody has unblocked her address. The MP's office is told, once, from Jane's proxy, in the thread of their reply, as a bounce would have told them.",
  );
  runSql(flowDatabase, `UPDATE letter_relays SET created_at = now() - interval '25 hours' WHERE letter_id = ${id}`);
  await runQueue(request);
  const notice = sentEmail(flowDatabase, id, "office-notice");
  expect(notice.To).toBe(`"Testy McTestface MP" <${OFFICE_ADDRESS}>`);
  expect(notice.TextBody).toBe(copy.notices.office("Jane Smith"));
  await emailFrame(page, notice, "The email the MP's office gets");

  story("The letter's history says the office was told.");
  const later = await openLetter(page, id);
  await expect(later.first()).toContainText(lettersCopy.letters.status.office_told);
  await frame(page, "The letter's history, the office told");
});

test("The daily limit", async ({ page, request, flowDatabase }) => {
  story(
    "The letters inbox sends at most 1,950 emails a day. Today it's nearly there. The MP replies to Jane, and the reply is relayed with the last of the day. A second reply has to wait.",
  );
  const jane = madeUpAddress("Jane Smith", 38);
  const janes = await writeLetter(page, flowDatabase, jane);
  // A day's sends from the letters inbox, all but one: room for a relay, but not a letter and its copy. Rows, as
  // no flow sends thousands in its time.
  runSql(
    flowDatabase,
    `WITH sent AS (INSERT INTO sends (purpose, address, outcome, message_id, provider, went_as)
       SELECT 'relay', 'someone@example.com', 'sent', 'filler-' || n, 'gmail', 'email' FROM generate_series(1, 1947) n
       RETURNING id, provider)
     INSERT INTO email_sends (send_id, provider, sender) SELECT id, provider, '${LETTERS_INBOX}' FROM sent`,
  );
  deliver(flowDatabase, { from: OFFICE, to: JANES_PROXY, text: MP_REPLY });
  await readInbox(request);
  // Its relay took the last of the day: it went. The next waits.
  deliver(flowDatabase, {
    from: OFFICE,
    to: JANES_PROXY,
    subject: "Re: A further note",
    text: "Dear Jane,\r\n\r\nOne more thing.\r\n",
  });
  await readInbox(request);
  expect(sentIds(flowDatabase, janes, "relay")).toHaveLength(1);

  expect(
    runSql(
      flowDatabase,
      `SELECT count(*) FROM sends s JOIN email_sends e ON e.send_id = s.id
       WHERE e.sender = '${LETTERS_INBOX}' AND s.outcome = 'sent' AND s.at > now() - interval '1 day'`,
    ),
  ).toEqual(["1950"]);
  story("Sam writes to the same MP. His letter can't go yet, so the page he sees says it will go within the hour.");
  const sam = madeUpAddress("Sam Smith", 39);
  await fakeTurnstile(page);
  await lookUpTestMp(page, BASE, TEST_MPS[0], "Sam Smith");
  await fillLetter(page, sam);
  await page.getByRole("button", { name: copy.preview.send }).click();
  await expect(page.getByRole("status")).toHaveText(copy.sent.queued(TEST_MPS[0].name));
  await frame(page, "The page Sam sees");
  story("On his letter's page, staff see it's waiting, and why.");
  const sams = letterIdOf(flowDatabase, sam);
  let entries = await openLetter(page, sams);
  await expect(entries.first()).toContainText(history.reasons.daily_limit!);
  await frame(page, "Sam's letter, waiting");
  story(
    "Three hours on, Sam's letter is still waiting, so the health check of sending goes red, which the outside monitor posts in Discord.",
  );
  // By the fixture's clock, as the site's is.
  runSql(
    flowDatabase,
    `UPDATE letters SET created_at = fixture.now() - interval '3 hours 10 minutes' WHERE id = ${sams}`,
  );
  const health = await request.get(`${BASE}/api/health/technical/sending`);
  expect(health.status()).toBe(503);
  expect((await health.json()).checks["letters-queue"]).toEqual({ status: "bad", hoursWaited: 3, limitHours: 3 });
  story(
    "The next day, the hourly job sends what's waiting: the MP's second reply to Jane first, then Sam's letter and his copy.",
  );

  // A day on, the next hour's run: the waiting relay first, then the letter and its copy.
  runSql(flowDatabase, "DELETE FROM sends WHERE message_id LIKE 'filler-%'");
  expect(await runQueue(request)).toEqual({ sent: 2, left: 0 });
  const order = runSql(
    flowDatabase,
    `SELECT purpose || ' ' || letter_id FROM sends WHERE purpose IN ('relay', 'letter') AND outcome = 'sent' ORDER BY id DESC LIMIT 2`,
  );
  expect(order).toEqual([`letter ${sams}`, `relay ${janes}`]);
  entries = await openLetter(page, sams);
  await expect(entries.first()).toContainText(lettersCopy.letters.status.copy_sent);
  await frame(page, "Sam's letter, sent");
});

test("Jane changes the letter", async ({ page, flowDatabase }) => {
  story("Jane cuts the sentence asking for a meeting, and adds a paragraph of her own.");
  const sender = madeUpAddress("Jane Smith", 40);
  await fakeTurnstile(page);
  await lookUpTestMp(page, BASE);
  // The sentence asking for a meeting, cut; a paragraph of her own, added.
  const meeting = "I would also like you to arrange a short meeting with me to discuss this important matter.";
  await editor(page).evaluate((element, text) => {
    // Through the editor's own command, as a click into a wrapped line on a phone lands its caret unreliably.
    const tiptap = (element as HTMLElement & { editor: EditorHandle }).editor;
    let range = { from: 0, to: 0 };
    tiptap.state.doc.descendants((node, pos) => {
      if (node.isTextblock && node.textContent === text) range = { from: pos, to: pos + node.nodeSize };
    });
    tiptap.chain().focus().deleteRange(range).run();
  }, meeting);
  await expect(editor(page)).not.toContainText(meeting);
  await newParagraphAboveSignOff(page);
  await page.keyboard.type("My children ask me about AI every week, and I don't know what to tell them.");
  // Typing scrolls the window to keep the caret in view, not to the same place each time; the frame is of the
  // page as a whole, so from its top.
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await scrollSettled(page);
  await frame(page, "Jane's letter");
  story(
    "She sends it. On the letter's page, staff see only what she changed. The paragraphs she left alone are folded.",
  );
  await fillLetter(page, sender);
  await page.getByRole("button", { name: copy.preview.send }).click();
  await expect(page.getByRole("status")).toHaveText(copy.sent.body(TEST_MPS[0].name));
  await logIn(page, flowDatabase, WITH_SUPPORTERS);
  await openLetter(page, letterIdOf(flowDatabase, sender));

  const words = lettersCopy.letterChanges;
  const letter = page.getByRole("article").first();
  await expect(letter.locator("ins").first()).toContainText("My children ask me about AI");
  await expect(letter.locator("del").first()).toContainText("arrange a short meeting");
  // The campaign's paragraphs she left alone, folded.
  const unchanged = letter.getByText("national security").first();
  await expect(unchanged).toBeHidden();
  await frame(page, "The letter's page");
  story("Clicking a fold opens it.");
  await letter
    .getByText(/unchanged/)
    .first()
    .click();
  await expect(unchanged).toBeVisible();
  await frame(page, "A fold opened");
  story("Show as sent shows the letter as the MP got it.");
  await letter.getByRole("button", { name: words.asSent }).click();
  await expect(letter).not.toContainText("arrange a short meeting");
  await expect(letter.locator("ins")).toHaveCount(0);
  await expect(letter.getByRole("button", { name: words.showChanges })).toBeVisible();
  await frame(page, "The letter as sent");
});

test("A reply to an older letter", async ({ page, request, flowDatabase }) => {
  story(
    "Letters written before the letters inbox each went from an address of their own on letters.pauseai.uk. Replies to them still come in, and are forwarded to the writer and to the shared inbox.",
  );
  const sender = madeUpAddress("Jane Smith", 41);
  // A letter sent before the letters inbox, from its own address on letters.pauseai.uk by Postmark.
  const twentyDaysAgo = sql("now() - interval '20 days'");
  const { id } = addRowTo(flowDatabase, "letters", {
    notable_person_id: sql("(SELECT id FROM politicians WHERE test_postcode = 'ZZ99ZZ')"),
    created_at: twentyDaysAgo,
    sent_at: twentyDaysAgo,
  });
  const entry = addRowTo(flowDatabase, "form_entries", {
    email: sender,
    address_first_line: "1 High Street",
    postcode: "ZZ9 9ZZ",
    created_at: twentyDaysAgo,
  });
  addRowTo(flowDatabase, "letters_from_supporters", {
    id,
    entry_id: entry.id,
    subject: "Please back a pause",
    postmark_mailbox: "jane.smith.482913",
  });
  // Sent by Postmark, as every letter before the letters inbox was.
  addEmailSendTo(flowDatabase, {
    at: twentyDaysAgo,
    purpose: "letter",
    letter_id: id,
    address: "test-mp@parliament.example",
    message_id: "old-letter-1",
    provider: "postmark",
  });
  const address = "jane.smith.482913@letters.pauseai.uk";
  const office = { Email: OFFICE_ADDRESS, Name: "Testy McTestface MP" };
  // With the server's RawEmailEnabled on, Postmark sends the whole message too.
  const raw = [
    `From: ${office.Name} <${OFFICE_ADDRESS}>`,
    `To: ${address}`,
    "Subject: Re: Please back a pause",
    "Date: Fri, 16 Oct 2026 13:00:00 +0100",
    "Message-ID: <old-reply-1@parliament.example>",
    "Content-Type: text/plain; charset=utf-8",
    "",
    MP_REPLY,
  ].join("\r\n");
  expect(
    await inbound(request, address, { FromFull: office, MessageID: "old-reply-1", TextBody: MP_REPLY, RawEmail: raw }),
  ).toBe(2);
  const forwarded = newestEmailTo(sender)!;
  expect(forwarded.TextBody).toContain(copy.forwardedReply.toSender(office.Name));
  expect(forwarded.ReplyTo).toBe(`"${office.Name}" <${OFFICE_ADDRESS}>, "Jane Smith" <${address}>`);
  await emailFrame(page, forwarded, "The reply, as Jane gets it");
  story(
    "The letter's history says where the reply went, and why, and that Postmark sent the letter and brought the reply.",
  );
  await logIn(page, flowDatabase, WITH_SUPPORTERS);
  const entries = await openLetter(page, id);
  await expect(entries.first()).toContainText(history.handlingReasons.sender);
  await expect(entries.first()).toContainText(`${POLICY_INBOX} · `);
  await expect(entries.first().getByText(lettersCopy.letters.backends.postmark, { exact: true })).toBeVisible();
  await expect(entries.last().getByText(lettersCopy.letters.backends.postmark, { exact: true })).toBeVisible();
  await frame(page, "The letter's history");
  story("The reply itself is kept too, so its words are on the letter's page, below the letter.");
  const thread = page.getByRole("region", { name: lettersCopy.letterThread.title });
  await expect(thread.getByRole("article")).toHaveCount(2);
  await expect(thread.getByRole("article").last()).toContainText(
    "Thank you for writing to me about the risks from frontier AI",
  );
  await inView(thread.getByRole("article").last());
  await frame(page, "The reply, on the letter's page");
});

test("Erasing Jane when her mail can't be cleared", async ({ page, request, flowDatabase }) => {
  story(
    "Jane wrote to her MP and got a reply, which the site keeps. She asks to be erased, but the kept mail can't be cleared: the erasure is done all the same, and the list says what couldn't be.",
  );
  const sender = madeUpAddress("Jane Smith", 38);
  await writeLetter(page, flowDatabase, sender);
  deliver(flowDatabase, { from: OFFICE, to: JANES_PROXY, text: MP_REPLY });
  expect(await readInbox(request)).toMatchObject({ replies: 1 });
  failService(flowDatabase, "blobs.fixture.invalid", FAILING_DIR);
  await logIn(page, flowDatabase, WITH_SUPPORTERS);
  await page.goto(`${BASE}${staffHref.supporters}`);
  await page.getByRole("link", { name: "Jane Smith" }).click();
  await page
    .locator("summary", { has: page.getByRole("heading", { name: supportersCopy.supporters.detail.everythingTitle }) })
    .click();
  await page.getByRole("link", { name: erasureCopy.erase.title }).click();
  await page.getByRole("textbox", { name: erasureCopy.erase.referenceLabel }).fill("Request of 16 Oct 2026");
  await page.getByRole("checkbox", { name: erasureCopy.erase.confirm }).check();
  await page.getByRole("button", { name: erasureCopy.erase.button }).click();
  // The blobs client tries a failing request again, a second apart (failing-services.ts), before giving up.
  await expect(page).toHaveURL(/\/staff\/supporters\/people\?erased=partly&why=mail$/, { timeout: 60_000 });
  await expect(page.getByRole("status")).toContainText(erasureCopy.erase.partly);
  await expect(page.getByRole("status")).toContainText(erasureCopy.erase.notCleared.mail);
  await expect(page.getByRole("link", { name: "Jane Smith" })).toHaveCount(0);
  await frame(page, "Erased, but her mail couldn't be cleared");
});
