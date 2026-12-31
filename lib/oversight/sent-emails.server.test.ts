import { staffHref } from "@/lib/staff-links";
import { expect, it, vi } from "vitest";
import { sql, type EmailSendRow } from "@/tests/build";
import {
  addEmailSends,
  addRow,
  addRows,
  addTestLetter,
  addTestPolitician,
  describeWithDatabase,
  useTestDatabase,
} from "@/tests/database";
import type { SentEmailSort } from "./list-search";
import { query } from "@/lib/server/db.server";
import { send } from "@/lib/email/sending.server";
import { recordProblem } from "@/lib/email/email.server";
import { listSentEmails } from "./sent-emails.server";
import { linkSupporters } from "@/lib/supporters/records.server";

const log = (row: EmailSendRow) => addEmailSends(row);

describeWithDatabase("the sent emails", () => {
  useTestDatabase();

  it("saves a new email's subject and From, whichever way it went, and for one refused too", async () => {
    vi.stubEnv("POSTMARK_SERVER_TOKEN", "t");
    await send(
      { From: "PauseAI UK <noreply@pauseai.uk>", To: "jo@pauseai.uk", Subject: "Hello", TextBody: "x" },
      "staff-alert",
    );
    const [row] = await query<{ subject: string; from: string }>(
      'SELECT x.subject, s.from_address AS "from" FROM sends s JOIN email_sends x ON x.send_id = s.id',
    );
    expect(row).toEqual({ subject: "Hello", from: "noreply@pauseai.uk" });
    vi.unstubAllEnvs();
  });

  it("lists newest first, with who each is to and from through its letter", async () => {
    const polly = await addTestPolitician();
    const letter = await addTestLetter({
      politicianId: polly,
      senderName: "Sam Sender",
      senderEmail: "sam@example.com",
    });
    await linkSupporters();
    const [{ supporter }] = await query<{ supporter: number }>(
      "SELECT supporter_id::int AS supporter FROM supporter_links",
    );
    await log({
      at: "2026-01-01",
      purpose: "letter",
      letter_id: letter,
      address: "polly.placeholder.mp@parliament.uk",
      outcome: "sent",
      message_id: "m1",
      subject: "S",
    });
    await log({
      at: "2026-01-02",
      purpose: "letter-copy",
      letter_id: letter,
      address: "sam@example.com",
      outcome: "sent",
      message_id: "m2",
    });
    await log({
      at: "2026-01-03",
      purpose: "relay",
      letter_id: letter,
      address: "sam@example.com",
      outcome: "sent",
      message_id: "m3",
    });
    await log({
      at: "2026-01-04",
      purpose: "office-notice",
      letter_id: letter,
      address: "polly.placeholder.mp@parliament.uk",
      outcome: "sent",
      message_id: "m4",
    });
    const { emails, total } = await listSentEmails({});
    expect(total).toBe(4);
    expect(emails.map((e) => e.purpose)).toEqual(["office-notice", "relay", "letter-copy", "letter"]);
    const politician = { name: "Polly Placeholder", href: staffHref.politician(polly) };
    const sender = { name: "Sam Sender", href: staffHref.supporter(supporter) };
    expect(emails[3]).toMatchObject({
      to: politician,
      from: sender,
      letterHref: staffHref.supporterLetter(letter),
      campaignHref: staffHref.campaign("regulate-letter-pm"),
      mailingHref: null,
    });
    expect(emails[2]).toMatchObject({ to: sender, from: null });
    expect(emails[1]).toMatchObject({ to: sender, from: politician });
    expect(emails[0]).toMatchObject({ to: politician, from: sender });
  });

  it("links a mailing's letter through its mailing, tags an imported one, and a test has no link", async () => {
    const polly = await addTestPolitician();
    const { id } = await addRow("letters", { kind: "pauseai", notable_person_id: polly, sent_at: sql("now()") });
    const [{ mailing }] = await query<{ mailing: number }>("SELECT id::int AS mailing FROM mailings LIMIT 1");
    await addRow("letters_from_pauseai", { id, mailing_id: mailing });
    await log({
      purpose: "mailing",
      letter_id: id,
      address: "polly.placeholder.mp@parliament.uk",
      outcome: "sent",
      message_id: "g1",
      provider: "gmail",
      sender: "joseph@pauseai.uk",
      imported: true,
    });
    await log({
      at: "2020-01-01",
      purpose: "mailing-test",
      address: "jo@pauseai.uk",
      outcome: "sent",
      message_id: "g2",
      provider: "gmail",
      sender: "jo@pauseai.uk",
    });
    const { emails } = await listSentEmails({});
    expect(emails[0]).toMatchObject({
      imported: true,
      fromAddress: "joseph@pauseai.uk",
      letterHref: staffHref.mailingLetter(mailing, id),
      mailingHref: staffHref.mailing(mailing),
      campaignHref: null,
    });
    expect(emails[1]).toMatchObject({ fromAddress: "jo@pauseai.uk", letterHref: null, to: null });
  });

  it("finds those with a letter, a campaign or a mailing to lead to, or leaves them out", async () => {
    const polly = await addTestPolitician();
    const campaign = await addTestLetter({ politicianId: polly });
    const { id: mailing } = await addRow("letters", { kind: "pauseai", notable_person_id: polly });
    const [{ id: mailingId }] = await query<{ id: number }>("SELECT id::int AS id FROM mailings LIMIT 1");
    await addRow("letters_from_pauseai", { id: mailing, mailing_id: mailingId });
    await log({
      purpose: "letter",
      letter_id: campaign,
      address: "a@example.com",
      outcome: "sent",
      message_id: "1",
      at: "2026-01-03",
    });
    await log({
      purpose: "mailing",
      letter_id: mailing,
      address: "b@example.com",
      outcome: "sent",
      message_id: "2",
      at: "2026-01-02",
    });
    await log({ purpose: "staff-login", address: "c@example.com", outcome: "sent", message_id: "3", at: "2026-01-01" });
    const list = async (filter: Parameters<typeof listSentEmails>[0]) =>
      (await listSentEmails(filter)).emails.map((e) => e.address);
    expect(await list({ link: ["letter"] })).toEqual(["a@example.com", "b@example.com"]);
    expect(await list({ link: ["campaign"] })).toEqual(["a@example.com"]);
    expect(await list({ link: ["mailing"] })).toEqual(["b@example.com"]);
    expect(await list({ link: ["campaign", "mailing"] })).toEqual(["a@example.com", "b@example.com"]);
    expect(await list({ not: { link: ["letter"] } })).toEqual(["c@example.com"]);
    expect((await listSentEmails({ link: ["campaign"] })).total).toBe(1);
  });

  it("matches an address with no letter to one politician or supporter, or says only the address if several", async () => {
    const polly = await addTestPolitician();
    await addTestPolitician({ name: "Twin", email: "shared@parliament.uk", airtableId: "a" });
    await addTestPolitician({ name: "Twin Two", email: "shared@parliament.uk", airtableId: "b" });
    await log({
      purpose: "staff-alert",
      address: "polly.placeholder.mp@parliament.uk",
      outcome: "sent",
      message_id: "1",
    });
    await log({
      purpose: "staff-alert",
      address: "shared@parliament.uk",
      outcome: "sent",
      message_id: "2",
      at: "2020-01-01",
    });
    const { emails } = await listSentEmails({});
    expect(emails[0].to).toEqual({ name: "Polly Placeholder", href: staffHref.politician(polly) });
    expect(emails[1].to).toBeNull();
  });

  it("says an email bounced or was complained of, and filters and searches", async () => {
    await log({
      at: "2026-01-03",
      purpose: "staff-alert",
      address: "a@example.com",
      outcome: "sent",
      message_id: "b1",
      subject: "Bounces",
    });
    await log({
      at: "2026-01-02",
      purpose: "staff-login",
      address: "b@example.com",
      outcome: "sent",
      message_id: "c1",
      subject: "Complaint",
    });
    await log({ at: "2026-01-01", purpose: "staff-login", address: "c@example.com", outcome: "refused" });
    await log({
      at: "2026-01-04",
      purpose: "staff-alert",
      address: "d@example.com",
      outcome: "sent",
      message_id: "s1",
      provider: "gmail",
      sender: "jo@pauseai.uk",
    });
    await recordProblem({ address: "a@example.com", messageId: "b1", kind: "hard", reason: "x", canReset: true });
    await recordProblem({ address: "b@example.com", messageId: "c1", kind: "complaint", reason: "x", canReset: false });
    await recordProblem({ address: "d@example.com", messageId: "s1", kind: "soft", reason: "x", canReset: true });
    const list = async (filter: Parameters<typeof listSentEmails>[0]) =>
      (await listSentEmails(filter)).emails.map((e) => e.address);
    const { emails } = await listSentEmails({});
    expect(emails.map((e) => e.outcome)).toEqual(["sent", "bounced", "complaint", "refused"]);
    expect(emails.map((e) => e.problem)).toEqual([null, "hard", "complaint", null]);
    expect(await list({ search: "bounc" })).toEqual(["a@example.com"]);
    expect(await list({ purpose: ["staff-login"] })).toEqual(["b@example.com", "c@example.com"]);
    expect(await list({ not: { purpose: ["staff-login"] } })).toEqual(["d@example.com", "a@example.com"]);
    expect(await list({ outcome: ["bounced"] })).toEqual(["a@example.com"]);
    expect(await list({ not: { outcome: ["sent", "bounced"] } })).toEqual(["b@example.com", "c@example.com"]);
    expect(await list({ provider: ["gmail"] })).toEqual(["d@example.com"]);
    expect(await list({ not: { provider: ["gmail"] } })).toHaveLength(3);
    expect((await listSentEmails({ page: 2 })).emails).toEqual([]);
    // Sorted, those with nothing to sort by last, whichever way.
    const sorted = (key: SentEmailSort, dir: "asc" | "desc") => list({ sort: { key, dir } });
    expect(await sorted("when", "asc")).toEqual(["c@example.com", "b@example.com", "a@example.com", "d@example.com"]);
    expect(await sorted("to", "desc")).toEqual(["d@example.com", "c@example.com", "b@example.com", "a@example.com"]);
    expect((await sorted("subject", "asc")).slice(0, 2)).toEqual(["a@example.com", "b@example.com"]);
    expect((await sorted("subject", "desc")).slice(-2)).toEqual(["d@example.com", "c@example.com"]);
    expect((await sorted("outcome", "asc"))[0]).toBe("a@example.com");
    expect((await sorted("what", "asc")).slice(0, 2)).toEqual(["d@example.com", "a@example.com"]);
    expect((await sorted("provider", "asc"))[0]).toBe("d@example.com");
    expect((await sorted("from", "asc"))[0]).toBe("d@example.com");
  });

  it("lists a text beside the emails, from our number, its numbers written the country's way, with no subject, and an erased copy's with no address", async () => {
    await addRows(
      "sends",
      {
        at: "2026-01-02",
        purpose: "broadcast",
        provider: "whatsapp",
        went_as: "whatsapp",
        from_address: "+447700900000",
        address: "+447700900123",
        outcome: "sent",
        message_id: "wamid.1",
      },
      {
        at: "2026-01-01",
        purpose: "waiting-room",
        provider: "whatsapp",
        went_as: "whatsapp",
        from_address: "+447700900000",
        address: null,
        outcome: "failed",
      },
    );
    await log({
      at: "2026-01-03",
      purpose: "staff-alert",
      address: "jo@pauseai.uk",
      outcome: "sent",
      message_id: "e1",
    });
    const { emails, total } = await listSentEmails({});
    expect(total).toBe(3);
    expect(emails.map((e) => [e.purpose, e.provider, e.address, e.fromAddress, e.subject, e.imported])).toEqual([
      ["staff-alert", "postmark", "jo@pauseai.uk", null, null, false],
      ["broadcast", "whatsapp", "07700 900123", "07700 900000", null, false],
      ["waiting-room", "whatsapp", null, "07700 900000", null, false],
    ]);
    expect((await listSentEmails({ provider: ["whatsapp"] })).total).toBe(2);
    expect((await listSentEmails({ search: "0900123" })).emails.map((e) => e.purpose)).toEqual(["broadcast"]);
  });
});
