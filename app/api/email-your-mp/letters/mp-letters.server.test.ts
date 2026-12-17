import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HttpResponse } from "msw";
import { campaigns, copy } from "@/lib/content/pauseai-uk/email-your-mp";
import { draftLetter, signatureAddress, type CampaignLetter } from "@/lib/campaigns/email-your-mp";
import {
  openDraft,
  publishCampaignDraft,
  publishedLetter,
  saveCampaignDraft,
} from "@/lib/campaigns/campaign-letters.server";
import { createCampaign } from "@/lib/campaigns/made-campaigns.server";
import { draftHash } from "@/lib/letters/changes";
import { docFromMarkup, toText } from "@/lib/letters/format";
import { sql } from "@/tests/build";
import {
  addRow,
  addTestMp,
  addTestPolitician,
  connectTestGmail,
  describeWithDatabase,
  useTestDatabase,
} from "@/tests/database";
import { LETTERS_INBOX, recordGmail, testProxy } from "@/tests/gmail-sends";
import { resetLettersInbox } from "@/lib/server/fixtures/letters-inbox";
import { query } from "@/lib/server/db.server";
import { recordProblem } from "@/lib/email/email.server";
import { recentLetters } from "@/lib/letters/records.server";
import { LETTERS_DAILY_LIMIT } from "@/lib/letters/letters-inbox.server";
import { supporterProxy } from "@/lib/letters/proxies.server";
import { mayWriteTo, parseLetterForm, submitLetter, type LetterForm } from "./mp-letters.server";

// The real proxies, which a test can make fail once to see a letter's saving rolled back.
vi.mock("@/lib/letters/proxies.server", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/letters/proxies.server")>();
  return { ...real, supporterProxy: vi.fn(real.supporterProxy) };
});

/**
 * The draft the form gives Jane for the test MP from the letter to the PM's
 * latest version, or `version`: what the server rebuilds.
 */
async function testDraft(version?: CampaignLetter): Promise<string> {
  const letter = version ?? (await publishedLetter("regulate-letter-pm"))!;
  return toText(
    draftLetter(
      letter.body,
      {
        mp: { salutation: "Mr McTestface", name: "Testy McTestface MP", constituency: "Testshire" },
        senderName: "Jane Smith",
        meets: [],
      },
      signatureAddress("1 High Street\nTestville", "zz9 9zz"),
    ),
  );
}

const FORM: LetterForm = {
  campaign: "regulate-letter-pm",
  name: "Jane Smith",
  postcode: "zz9 9zz",
  address: "1 High Street\nTestville",
  email: "jane@example.com",
  subject: "Subject",
  // As the form drafts it: ending with the name, then the address and postcode, which the sender may edit.
  letter: docFromMarkup(
    "Dear Mr McTestface,\n\nPlease **do** sign.\n\nThanks,\n\nJane Smith\n\n1 High Street\nTestville\nZZ9 9ZZ",
  ),
  draftHash: "",
  consent: true,
  secondSend: false,
  nickname: "",
  turnstileToken: "token",
};

beforeEach(() => {
  vi.stubEnv("TURNSTILE_SECRET_KEY", "0xreal");
  vi.stubEnv("DEPLOY_CONTEXT", "deploy-preview");
  vi.stubEnv("POLICY_INBOX", "policy@example.org");
  vi.spyOn(console, "error").mockImplementation(() => {});
  resetLettersInbox();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("parseLetterForm", () => {
  it("trims strings, and treats anything else as empty", () => {
    expect(parseLetterForm({ name: " Jane ", consent: true, email: 5, draftHash: " 0badcafe " })).toMatchObject({
      name: "Jane",
      email: "",
      address: "",
      consent: true,
      draftHash: "0badcafe",
    });
    expect(parseLetterForm(null).consent).toBe(false);
    expect(parseLetterForm({ letter: "Dear MP" }).letter).toBeUndefined();
    expect(parseLetterForm({ letter: FORM.letter }).letter).toEqual(FORM.letter);
  });

  it("takes the version of the campaign's letter the form began with only as a whole number", () => {
    expect(parseLetterForm({ campaignLetterId: 4 }).campaignLetterId).toBe(4);
    expect(parseLetterForm({ campaignLetterId: "4" })).not.toHaveProperty("campaignLetterId");
    expect(parseLetterForm({ campaignLetterId: 4.5 })).not.toHaveProperty("campaignLetterId");
  });
});

describe("mayWriteTo", () => {
  it("allows the test MP anywhere, and real MPs only in production", () => {
    expect(mayWriteTo({ isTest: true })).toBe(true);
    expect(mayWriteTo({ isTest: false })).toBe(false);
    vi.stubEnv("DEPLOY_CONTEXT", "production");
    expect(mayWriteTo({ isTest: false })).toBe(true);
  });
});

describeWithDatabase("submitLetter", () => {
  useTestDatabase();

  const statuses = async () =>
    (await query<{ status: string }>("SELECT status FROM letter_events ORDER BY id")).map((e) => e.status);

  beforeEach(async () => {
    await addTestMp();
    await addTestPolitician();
    await connectTestGmail(LETTERS_INBOX);
  });

  it("keeps the second send a sender chose while their campaign offers it, and none once it doesn't", async () => {
    const secondSends = async () =>
      (await query<{ s: string | null }>("SELECT second_send AS s FROM letters_from_supporters ORDER BY id")).map(
        (row) => row.s,
      );
    await query(
      "UPDATE campaigns SET second_send_at = now() + interval '30 days', second_send_opening = 'Again.' WHERE slug = $1",
      [FORM.campaign],
    );
    await submitLetter({ ...FORM, secondSend: true });
    await submitLetter({ ...FORM, email: "sam@example.com", secondSend: false });
    // Its day has come: no longer offered, whatever the form says.
    await query("UPDATE campaigns SET second_send_at = now() WHERE slug = $1", [FORM.campaign]);
    await submitLetter({ ...FORM, email: "kim@example.com", secondSend: true });
    expect(await secondSends()).toEqual(["wanted", "declined", null]);
  });

  it("sends the letter from the sender's proxy to the MP, then their copy from it to the MP's, Bcc'd to them", async () => {
    const sent = recordGmail();
    expect(await submitLetter({ ...FORM, draftHash: draftHash(await testDraft()) })).toEqual({
      ok: true,
      writerKey: expect.any(String),
    });

    expect(sent).toHaveLength(2);
    const [letter, copied] = sent;
    expect(letter.account).toBe(LETTERS_INBOX);
    expect(letter.headers.get("from")).toBe(`"Jane Smith (via PauseAI)" <${testProxy("jane.smith")}>`);
    expect(letter.headers.get("to")).toBe('"Testy McTestface MP" <test-mp@parliament.example>');
    // Nobody else: no Cc, no Bcc, and nothing goes to the policy inbox.
    expect(letter.headers.has("cc")).toBe(false);
    expect(letter.headers.has("bcc")).toBe(false);
    expect(letter.headers.get("subject")).toBe("Subject");
    expect(letter.text).toBe(
      "Dear Mr McTestface,\n\nPlease do sign.\n\nThanks,\n\nJane Smith\n\n1 High Street\nTestville\nZZ9 9ZZ",
    );
    expect(letter.html).toContain("<p>Please <strong>do</strong> sign.</p>");
    const files = letter.mime.parts.slice(1);
    expect(files.map((f) => f.headers.get("content-disposition"))).toEqual(
      campaigns[0].attachments.map((a) => `attachment; filename="${a.file}"`),
    );
    expect(files[0].body.equals(readFileSync("public/pauseai-uk/pdfs/Frontier-AI-Open-Letter.pdf"))).toBe(true);

    const mpProxy = `"Testy McTestface MP (via PauseAI)" <${testProxy("testy.mctestface.mp")}>`;
    expect(copied.headers.get("from")).toBe(letter.headers.get("from"));
    // To her, by name, not Bcc'd, which Outlook junks more readily; replying reaches the MP's proxy.
    expect(copied.headers.get("to")).toBe(`"Jane Smith" <jane@example.com>`);
    expect(copied.headers.get("reply-to")).toBe(mpProxy);
    expect(copied.headers.get("bcc")).toBeUndefined();
    expect(copied.text).toBe(`${copy.letterCopy("Testy McTestface MP")}\n—\n\n${letter.text}`);
    expect(
      copied.html.startsWith(
        `<p style="color:#666666"><em>${copy.letterCopy("Testy McTestface MP")}</em></p><hr style="border:0;border-top:1px solid #dddddd">`,
      ),
    ).toBe(true);
    expect(copied.mime.parts.slice(1)).toHaveLength(campaigns[0].attachments.length);

    const [row] = await query<Record<string, unknown>>(
      `SELECT l.status, l.sent_at IS NOT NULL AS sent, s.copy_state, s.postmark_mailbox, s.draft, s.draft_approximate,
         s.own_words, s.letter, s.campaign_letter_id::int AS campaign_letter_id, p.tag, p.supporter_email, f.form, f.postcode, f.contact_consent
       FROM letters l JOIN letters_from_supporters s USING (id) JOIN proxies p ON p.id = s.proxy_id
         JOIN form_entries f ON f.id = s.entry_id`,
    );
    expect(row).toEqual({
      status: "sent",
      sent: true,
      copy_state: "sent",
      postmark_mailbox: null,
      draft: await testDraft(),
      draft_approximate: false,
      own_words: expect.any(Number),
      letter: FORM.letter,
      // The form said no version, so the latest.
      campaign_letter_id: (await publishedLetter("regulate-letter-pm"))!.id,
      tag: "jane.smith",
      supporter_email: "jane@example.com",
      form: "email-your-mp",
      postcode: "ZZ9 9ZZ",
      contact_consent: true,
    });
    expect(row.own_words).toBeGreaterThan(0);
    // The letters list has it.
    expect((await recentLetters({}))[0].ownWords).toBe(row.own_words);
    expect(await query("SELECT tag FROM proxies ORDER BY id")).toEqual([
      { tag: "jane.smith" },
      { tag: "testy.mctestface.mp" },
    ]);
    expect(await query("SELECT purpose, address, outcome, backend, sender FROM email_sends ORDER BY id")).toEqual([
      {
        purpose: "letter",
        address: "test-mp@parliament.example",
        outcome: "sent",
        backend: "gmail",
        sender: LETTERS_INBOX,
      },
      {
        purpose: "letter-copy",
        address: "jane@example.com",
        outcome: "sent",
        backend: "gmail",
        sender: LETTERS_INBOX,
      },
    ]);
    expect(await statuses()).toEqual(["sent", "copy_sent"]);
    // The sender is a supporter from the moment the letter is kept.
    expect(await query("SELECT matched_value FROM supporter_links")).toEqual([{ matched_value: "jane@example.com" }]);
  });

  it("keeps a supporter's proxy for every letter, and names another's with the same name apart", async () => {
    vi.stubEnv("DEPLOY_CONTEXT", "production");
    await submitLetter(FORM);
    await submitLetter({ ...FORM, campaign: "support-sobel-bill", email: "JANE@example.com" });
    await submitLetter({ ...FORM, email: "other.jane@example.com" });
    expect(
      await query("SELECT p.tag FROM letters_from_supporters s JOIN proxies p ON p.id = s.proxy_id ORDER BY s.id"),
    ).toEqual([{ tag: "jane.smith" }, { tag: "jane.smith" }, { tag: "jane.smith.2" }]);
  });

  it("marks the draft approximate when the form's was another, as after a deploy", async () => {
    await submitLetter({ ...FORM, draftHash: "0badcafe" });
    expect(await query("SELECT draft_approximate FROM letters_from_supporters")).toEqual([{ draft_approximate: true }]);
  });

  it("rebuilds the draft from the version the form began with, though staff have published another since", async () => {
    const first = (await publishedLetter("regulate-letter-pm"))!;
    await addRow("campaign_letters", {
      campaign: "regulate-letter-pm",
      subject: "Newer",
      body: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Newer." }] }] },
      published_at: sql("now() + interval '1 minute'"),
      published_by: "staff@pauseai.uk",
    });
    await submitLetter({ ...FORM, campaignLetterId: first.id, draftHash: draftHash(await testDraft(first)) });
    expect(
      await query("SELECT draft, draft_approximate, campaign_letter_id::int AS id FROM letters_from_supporters"),
    ).toEqual([{ draft: await testDraft(first), draft_approximate: false, id: first.id }]);
  });

  it("rebuilds from the latest version for a form whose version isn't one of the campaign's published ones", async () => {
    vi.stubEnv("DEPLOY_CONTEXT", "production");
    const latest = (await publishedLetter("regulate-letter-pm"))!;
    const bill = (await publishedLetter("support-sobel-bill"))!;
    const { id: draft } = await addRow("campaign_letters", {
      campaign: "regulate-letter-pm",
      subject: "Draft",
      body: latest.body,
    });
    await submitLetter({ ...FORM, campaignLetterId: draft });
    await submitLetter({ ...FORM, campaignLetterId: bill.id, email: "other@example.com" });
    expect(await query("SELECT campaign_letter_id::int AS id FROM letters_from_supporters ORDER BY id")).toEqual([
      { id: latest.id },
      { id: latest.id },
    ]);
  });

  it("refuses a letter for a campaign whose letter staff haven't published yet", async () => {
    const kept = await query("SELECT * FROM campaign_letters WHERE campaign = 'support-sobel-bill'");
    await query("DELETE FROM campaign_letters WHERE campaign = 'support-sobel-bill'");
    try {
      expect(await submitLetter({ ...FORM, campaign: "support-sobel-bill" })).toEqual({
        ok: false,
        reason: "unknown-campaign",
      });
    } finally {
      await query("INSERT INTO campaign_letters SELECT * FROM json_populate_recordset(NULL::campaign_letters, $1)", [
        JSON.stringify(kept),
      ]);
    }
  });

  it("sends a campaign without attachments without any", async () => {
    const sent = recordGmail();
    await submitLetter({ ...FORM, campaign: "support-sobel-bill" });
    expect(sent[0].mime.parts).toHaveLength(2);
  });

  it("sends a letter for a campaign staff made once its letter's published, with no attachments", async () => {
    const latest = (await publishedLetter("regulate-letter-pm"))!;
    const slug = "stop-the-race";
    await createCampaign(slug, { title: "Stop the race", ask: null }, "jo@pauseai.uk");
    const draft = await openDraft(slug, "jo@pauseai.uk", "Dear");
    await saveCampaignDraft(draft.id, 1, { subject: "Stop", body: latest.body }, "jo@pauseai.uk");
    expect(await submitLetter({ ...FORM, campaign: slug })).toEqual({ ok: false, reason: "unknown-campaign" });
    await publishCampaignDraft(draft.id, 2, "jo@pauseai.uk");
    const sent = recordGmail();
    expect(await submitLetter({ ...FORM, campaign: slug })).toEqual({ ok: true, writerKey: expect.any(String) });
    expect(sent[0].mime.parts).toHaveLength(2);
    expect(await query("SELECT campaign FROM letters_from_supporters")).toEqual([{ campaign: slug }]);
    // pauseai.info's old campaigns, with no letter published, take none.
    expect(await submitLetter({ ...FORM, campaign: "pauseai-info-liability" })).toMatchObject({
      reason: "unknown-campaign",
    });
  });

  it("pretends to accept a bot's letter, and sends nothing", async () => {
    const sent = recordGmail();
    expect(await submitLetter({ ...FORM, nickname: "bot" })).toEqual({ ok: true });
    expect(sent).toEqual([]);
    expect(await query("SELECT id FROM letters")).toEqual([]);
  });

  it("refuses a letter that fails the spam check", async () => {
    expect(await submitLetter({ ...FORM, turnstileToken: "" })).toEqual({
      ok: false,
      reason: "spam-wait",
    });
  });

  it("refuses missing fields, a bad email, one of ours, and an unknown campaign", async () => {
    expect(await submitLetter({ ...FORM, address: "" })).toMatchObject({
      reason: "missing-fields",
    });
    expect(await submitLetter({ ...FORM, letter: undefined })).toMatchObject({
      reason: "missing-fields",
    });
    expect(await submitLetter({ ...FORM, letter: docFromMarkup("\n- ") })).toMatchObject({
      reason: "missing-fields",
    });
    expect(await submitLetter({ ...FORM, email: "jane" })).toMatchObject({
      reason: "invalid-email",
    });
    for (const ours of [LETTERS_INBOX, testProxy("jane.smith"), "Policy@example.org"]) {
      expect(await submitLetter({ ...FORM, email: ours })).toMatchObject({
        reason: "our-address",
      });
    }
    expect(await submitLetter({ ...FORM, campaign: "nope" })).toMatchObject({
      reason: "unknown-campaign",
    });
  });

  it("refuses a name that can't go in an email's From line: too long, or with a control character", async () => {
    for (const name of ["J".repeat(101), "Jane\nBcc: someone@example.com", "Jane\u0007Smith"]) {
      expect(await submitLetter({ ...FORM, name })).toEqual({ ok: false, reason: "check-name" });
    }
    expect(await query("SELECT id FROM letters")).toEqual([]);
  });

  it("takes any address but the letters inbox's where there's no policy inbox", async () => {
    vi.stubEnv("POLICY_INBOX", "");
    expect(await submitLetter({ ...FORM, email: "policy@example.org" })).toEqual({
      ok: true,
      writerKey: expect.any(String),
    });
  });

  it("refuses a postcode with no MP, or an MP with no email", async () => {
    expect(await submitLetter({ ...FORM, postcode: "XX1 1XX" })).toMatchObject({
      reason: "no-recipient",
    });
    await query("UPDATE notable_people SET email = NULL WHERE id IN (SELECT id FROM politicians WHERE is_test)");
    expect(await submitLetter(FORM)).toMatchObject({ ok: false, reason: "no-recipient" });
  });

  it("outside production, writes only to the test MP", async () => {
    const sent = recordGmail();
    expect(await submitLetter({ ...FORM, postcode: "SW1A 1AA" })).toMatchObject({
      reason: "test-mp-only",
    });
    expect(sent).toEqual([]);
    vi.stubEnv("DEPLOY_CONTEXT", "production");
    expect(await submitLetter({ ...FORM, postcode: "SW1A 1AA" })).toEqual({ ok: true, writerKey: expect.any(String) });
    expect(sent).toHaveLength(2);
  });

  it("sends one letter per sender email per campaign, except to the test MPs", async () => {
    vi.stubEnv("DEPLOY_CONTEXT", "production");
    const real = { ...FORM, postcode: "SW1A 1AA" };
    expect(await submitLetter(real)).toEqual({ ok: true, writerKey: expect.any(String) });
    expect(await submitLetter({ ...real, email: "JANE@example.com" })).toEqual({
      ok: false,
      reason: "already-sent",
    });
    expect(await submitLetter({ ...real, campaign: "support-sobel-bill" })).toEqual({
      ok: true,
      writerKey: expect.any(String),
    });
    expect(await submitLetter({ ...real, email: "sam@example.com" })).toEqual({
      ok: true,
      writerKey: expect.any(String),
    });
    expect(await submitLetter(FORM)).toEqual({ ok: true, writerKey: expect.any(String) });
    expect(await submitLetter(FORM)).toEqual({ ok: true, writerKey: expect.any(String) });
    expect(await query("SELECT count(*)::int AS n FROM letters WHERE status = 'sent'")).toEqual([{ n: 5 }]);
  });

  it("keeps a letter it can't send at once, queued with why, and the sender is told it's on its way", async () => {
    recordGmail(() => HttpResponse.json({ error: { code: 503 } }, { status: 503 }));
    expect(await submitLetter(FORM)).toEqual({ ok: true, writerKey: expect.any(String), queued: "failed" });
    expect(await query("SELECT status FROM letters")).toEqual([{ status: "queued" }]);
    expect(await query("SELECT status, details FROM letter_events")).toEqual([
      { status: "queued", details: { reason: "failed" } },
    ]);
  });

  it("says of a letter whose send broke off that it may have gone, which doesn't wait, and leaves it for staff to check", async () => {
    // Gmail had the letter when the connection broke, so the MP may have it.
    const broken = recordGmail(() => HttpResponse.error());
    expect(await submitLetter(FORM)).toEqual({ ok: true, writerKey: expect.any(String), queued: "may-have-gone" });
    expect(broken).toHaveLength(1);
    // Not queued, so no run sends it again, and nothing in its history says it waits.
    expect(await query("SELECT status FROM letters")).toEqual([{ status: "sending" }]);
    expect(await query("SELECT status, details FROM letter_events")).toEqual([]);
  });

  it("queues every letter while the letters inbox isn't connected, or is at its daily limit", async () => {
    await query("DELETE FROM gmail_connections");
    expect(await submitLetter(FORM)).toEqual({ ok: true, writerKey: expect.any(String), queued: "not_connected" });
    await connectTestGmail(LETTERS_INBOX);
    await query(
      `INSERT INTO email_sends (purpose, address, outcome, message_id, backend, sender)
       SELECT 'relay', 'x@example.org', 'sent', 'm' || n, 'gmail', $1 FROM generate_series(1, $2) n`,
      [LETTERS_INBOX, LETTERS_DAILY_LIMIT - 1],
    );
    // Room for the letter, but not its copy as well.
    expect(await submitLetter(FORM)).toEqual({ ok: true, writerKey: expect.any(String), queued: "daily_limit" });
  });

  it("queues a letter to an MP whose address is blocked, until it works", async () => {
    const sent = recordGmail();
    await recordProblem({
      address: "test-mp@parliament.example",
      messageId: null,
      kind: "hard",
      reason: "",
      canReset: true,
    });
    expect(await submitLetter(FORM)).toEqual({ ok: true, writerKey: expect.any(String), queued: "blocked" });
    expect(sent).toEqual([]);
    expect(await statuses()).toEqual(["queued"]);
  });

  it("counts a queued letter as the sender's one for the campaign", async () => {
    vi.stubEnv("DEPLOY_CONTEXT", "production");
    await query("DELETE FROM gmail_connections");
    const real = { ...FORM, postcode: "SW1A 1AA" };
    expect(await submitLetter(real)).toMatchObject({ ok: true, queued: "not_connected" });
    expect(await submitLetter(real)).toEqual({ ok: false, reason: "already-sent" });
  });

  it("says it failed, and keeps nothing, if the letter can't be saved", async () => {
    const sent = recordGmail();
    // Saving fails after the letter's row is written, so finding none proves it was rolled back.
    vi.mocked(supporterProxy).mockRejectedValueOnce(new Error("the database went away"));
    expect(await submitLetter(FORM)).toMatchObject({ ok: false, reason: "failed" });
    expect(sent).toEqual([]);
    expect(await query("SELECT id FROM letters")).toEqual([]);
  });
});
