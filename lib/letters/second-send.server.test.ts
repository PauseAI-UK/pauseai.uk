import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { HttpResponse } from "msw";
import { copy } from "@/lib/content/pauseai-uk/email-your-mp";
import { addTestMp, connectTestGmail, describeWithDatabase, refuseWrites, useTestDatabase } from "@/tests/database";
import { resetLettersInbox } from "@/lib/server/fixtures/letters-inbox";
import { LETTERS_INBOX, recordGmail, stubLettersInboxEnv } from "@/tests/gmail-sends";
import { addAdmin } from "@/tests/notifications";
import { query } from "@/lib/server/db.server";
import { isBlocked, recordProblem } from "@/lib/email/email.server";
import { handleDeliveryProblem } from "@/lib/oversight/delivery-problems.server";
import { inRun } from "@/lib/server/run-store.server";
import { submitLetter, type LetterForm } from "../../app/api/email-your-mp/letters/mp-letters.server";
import { docFromMarkup } from "./format";
import { sendLetterQueue } from "./queue.server";
import { sendSecondCopy, sendSecondSend, uncertainSecondSends } from "./second-send.server";
import { letterProblems } from "./copy";

// The check of an address before something goes to it, which a test has say no once to stand for an address
// blocked between that check and the send's own.
vi.mock("@/lib/email/email.server", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/email/email.server")>();
  return { ...real, isBlocked: vi.fn(real.isBlocked) };
});

const JANE = "jane@example.com";
const JANE_LINE = `"Jane Smith" <${JANE}>`;
const MP = "test-mp@parliament.example";
const MP_LINE = `"Testy McTestface MP" <${MP}>`;
const OPENING = "I wrote to you before Christmas & am writing again.\n\nPlease <do> reply.";

const FORM: LetterForm = {
  campaign: "regulate-letter-pm",
  name: "Jane Smith",
  postcode: "zz9 9zz",
  address: "1 High Street",
  email: JANE,
  subject: "Please back a pause",
  letter: docFromMarkup("Dear Mr McTestface,\n\nPlease back a pause.\n\nJane Smith"),
  draftHash: "",
  consent: false,
  secondSend: false,
  nickname: "",
  turnstileToken: "",
};

const disconnect = () => query("DELETE FROM gmail_connections");
const block = (address: string) =>
  recordProblem({ address, messageId: null, kind: "hard", reason: "No such user", canReset: true });
const blockedAfterTheCheck = async (address: string) => {
  await block(address);
  vi.mocked(isBlocked).mockResolvedValueOnce(false);
};
const state = async () =>
  (
    await query<{ second: string | null; copy: string | null }>(
      "SELECT second_send AS second, second_copy_state AS copy FROM letters_from_supporters",
    )
  )[0];
const statuses = async () =>
  (await query<{ status: string }>("SELECT status FROM letter_events ORDER BY id")).map((e) => e.status);
const run = () => sendLetterQueue(Date.now() + 10_000);

describeWithDatabase("a campaign's second send", () => {
  useTestDatabase();

  beforeEach(async () => {
    stubLettersInboxEnv();
    vi.spyOn(console, "error").mockImplementation(() => {});
    resetLettersInbox();
    await addTestMp();
    await connectTestGmail(LETTERS_INBOX);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  /** Jane's letter, sent, whose second send she kept, its campaign's time for it come. Returns its ID. */
  async function due(): Promise<number> {
    await submitLetter(FORM);
    await query(
      "UPDATE campaigns SET second_send_at = now() - interval '1 minute', second_send_opening = $1 WHERE slug = $2",
      [OPENING, FORM.campaign],
    );
    await query("UPDATE letters_from_supporters SET second_send = 'wanted'");
    return (await query<{ id: number }>("SELECT id::int AS id FROM letters"))[0].id;
  }

  it("goes to the MP in the first letter's thread, opening with staff's line, then Jane's copy in hers", async () => {
    await due();
    const sent = recordGmail();
    expect(await run()).toEqual({ sent: 1, left: 0 });
    expect(sent.map((s) => s.headers.get("to"))).toEqual([MP_LINE, JANE_LINE]);
    const [toMp, toJane] = sent;
    expect(toMp.headers.get("subject")).toBe("Re: Please back a pause");
    const messageId = async (purpose: string) =>
      (await query<{ id: string }>("SELECT rfc_message_id AS id FROM email_sends WHERE purpose = $1", [purpose]))[0].id;
    expect(toMp.headers.get("in-reply-to")).toBe(`<${await messageId("letter")}>`);
    expect(toJane.headers.get("in-reply-to")).toBe(`<${await messageId("letter-copy")}>`);
    expect(toMp.text).toMatch(
      /^I wrote to you before Christmas & am writing again\.\n\nPlease <do> reply\.\n\n⁂ On \d+ \w+ \d{4}, Jane Smith wrote:\n\n> Dear Mr McTestface,\n>\n> Please back a pause\./,
    );
    expect(toMp.html).toContain(
      "<p>I wrote to you before Christmas &amp; am writing again.</p><p>Please &lt;do&gt; reply.</p>",
    );
    expect(toMp.html).toContain("<blockquote");
    expect(toJane.text).toMatch(new RegExp(`^${copy.secondSendCopy("Testy McTestface MP")}\n—\n\nI wrote`));
    expect(toJane.headers.get("reply-to")).toMatch(/Testy McTestface MP \(via PauseAI\)/);
    expect(await state()).toEqual({ second: "sent", copy: "sent" });
    expect((await statuses()).slice(-2)).toEqual(["second_sent", "second_copy_sent"]);
    // Nothing goes twice.
    expect(await run()).toEqual({ sent: 0, left: 0 });
  });

  it("waits for its campaign's time, and for the first send to have gone", async () => {
    await due();
    await query("UPDATE campaigns SET second_send_at = now() + interval '1 day' WHERE slug = 'regulate-letter-pm'");
    const sent = recordGmail();
    expect(await run()).toEqual({ sent: 0, left: 0 });
    await query("UPDATE campaigns SET second_send_at = now() - interval '1 minute' WHERE slug = 'regulate-letter-pm'");
    await query("UPDATE letters SET status = 'bounced'");
    expect(await run()).toEqual({ sent: 0, left: 0 });
    expect(sent).toEqual([]);
    expect(await state()).toEqual({ second: "wanted", copy: null });
  });

  it("leaves one already taken, or not wanted, alone", async () => {
    const id = await due();
    await query("UPDATE letters_from_supporters SET second_send = 'cancelled'");
    const sent = recordGmail();
    expect(await sendSecondSend(id)).toBe(false);
    await sendSecondCopy(id);
    expect(sent).toEqual([]);
  });

  it("puts it back while the MP's address is missing or blocked, or the letters inbox can't send", async () => {
    const id = await due();
    const sent = recordGmail();
    await block(MP);
    expect(await sendSecondSend(id)).toBe(false);
    await query("DELETE FROM email_blocks");
    await query("UPDATE notable_people SET email = NULL");
    expect(await sendSecondSend(id)).toBe(false);
    await query("UPDATE notable_people SET email = $1", [MP]);
    await disconnect();
    expect(await run()).toEqual({ sent: 0, left: 1 });
    expect(sent).toEqual([]);
    expect(await state()).toEqual({ second: "wanted", copy: null });
  });

  it("puts it back when Gmail refuses it, for itself or for now, or the MP's address is blocked as it goes", async () => {
    const id = await due();
    recordGmail(() => new HttpResponse("Bad", { status: 400 }));
    expect(await sendSecondSend(id)).toBe(false);
    recordGmail(() => HttpResponse.json({ error: { code: 500 } }, { status: 500 }));
    expect(await sendSecondSend(id)).toBe(false);
    await blockedAfterTheCheck(MP);
    const sent = recordGmail();
    expect(await sendSecondSend(id)).toBe(false);
    expect(sent).toEqual([]);
    expect(await state()).toEqual({ second: "wanted", copy: null });
  });

  it("leaves one whose send broke off sending, then uncertain, for a person to check, never sent again", async () => {
    const id = await due();
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    recordGmail(() => HttpResponse.error());
    expect(await sendSecondSend(id)).toBe(false);
    expect(await state()).toEqual({ second: "sending", copy: null });
    expect(error.mock.calls.map(([what]) => what)).toContain(letterProblems.secondMayHaveGone({ letter: id }).what);
    const reported = () => inRun(async (r) => (await uncertainSecondSends(), r.problems));
    // One just taken may be going now.
    expect(await reported()).toEqual([]);
    await query("UPDATE letters_from_supporters SET second_send_taken_at = now() - interval '16 minutes'");
    expect((await reported()).map((p) => p.code)).toEqual(["letters.secondUncertain"]);
    expect(await state()).toEqual({ second: "uncertain", copy: null });
    expect((await statuses()).at(-1)).toBe("second_uncertain");
    const later = recordGmail();
    expect(await run()).toEqual({ sent: 0, left: 0 });
    expect(later).toEqual([]);
  });

  it("puts it back when making it goes wrong before it's sent", async () => {
    const id = await due();
    await query(`UPDATE letters_from_supporters SET letter = '"not a letter"'`);
    const sent = recordGmail();
    expect(await sendSecondSend(id)).toBe(false);
    expect(sent).toEqual([]);
    expect(await state()).toEqual({ second: "wanted", copy: null });
  });

  it("sends a copy left queued by an earlier run", async () => {
    await due();
    await query("UPDATE letters_from_supporters SET second_send = 'sent', second_copy_state = 'queued'");
    const sent = recordGmail();
    expect(await run()).toEqual({ sent: 0, left: 0 });
    expect(sent.map((s) => s.headers.get("to"))).toEqual([JANE_LINE]);
    expect(await state()).toEqual({ second: "sent", copy: "sent" });
  });

  it("counts it gone, without its copy, when marking it sent fails", async () => {
    const id = await due();
    const sent = recordGmail();
    await refuseWrites("letters_from_supporters", "NEW.second_send = 'sent'");
    expect(await sendSecondSend(id)).toBe(true);
    expect(sent).toHaveLength(1);
    expect(await state()).toEqual({ second: "sending", copy: null });
  });

  it("holds the copy while Jane's address is blocked, and keeps it queued while it can't go", async () => {
    const id = await due();
    await query("UPDATE letters_from_supporters SET second_send = 'sent', second_copy_state = 'queued'");
    await disconnect();
    await sendSecondCopy(id);
    expect(await state()).toEqual({ second: "sent", copy: "queued" });
    await connectTestGmail(LETTERS_INBOX);
    recordGmail(() => new HttpResponse("Bad", { status: 400 }));
    await sendSecondCopy(id);
    recordGmail(() => HttpResponse.json({ error: { code: 500 } }, { status: 500 }));
    await sendSecondCopy(id);
    await blockedAfterTheCheck(JANE);
    await sendSecondCopy(id);
    expect(await state()).toEqual({ second: "sent", copy: "queued" });
    // The next try finds the block first.
    await sendSecondCopy(id);
    expect(await state()).toEqual({ second: "sent", copy: "held" });
    expect((await statuses()).at(-1)).toBe("second_copy_held");
  });

  it("leaves a copy whose send broke off, or couldn't be marked sent, sending, then uncertain", async () => {
    const id = await due();
    await query("UPDATE letters_from_supporters SET second_send = 'sent', second_copy_state = 'queued'");
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    recordGmail(() => HttpResponse.error());
    await sendSecondCopy(id);
    expect(await state()).toEqual({ second: "sent", copy: "sending" });
    expect(error.mock.calls.map(([what]) => what)).toContain(letterProblems.secondCopyMayHaveGone({ letter: id }).what);
    await query(
      "UPDATE letters_from_supporters SET second_copy_state = 'queued', second_copy_taken_at = now() - interval '16 minutes'",
    );
    recordGmail();
    await refuseWrites("letters_from_supporters", "NEW.second_copy_state = 'sent'");
    await sendSecondCopy(id);
    expect(await state()).toEqual({ second: "sent", copy: "sending" });
    await query("UPDATE letters_from_supporters SET second_copy_taken_at = now() - interval '16 minutes'");
    const problems = await inRun(async (r) => (await uncertainSecondSends(), r.problems));
    expect(problems.map((p) => p.code)).toEqual(["letters.secondCopyUncertain"]);
    expect(await state()).toEqual({ second: "sent", copy: "uncertain" });
  });

  it("puts a copy back when logging Gmail's refusal fails", async () => {
    const id = await due();
    await query("UPDATE letters_from_supporters SET second_send = 'sent', second_copy_state = 'queued'");
    recordGmail(() => HttpResponse.json({ error: { code: 500 } }, { status: 500 }));
    await refuseWrites("email_sends", "NEW.outcome = 'failed'", "INSERT");
    await sendSecondCopy(id);
    expect(await state()).toEqual({ second: "sent", copy: "queued" });
  });

  it("a bounce of either is in the letter's history, and blocks the address", async () => {
    await addAdmin();
    await due();
    recordGmail();
    await run();
    const sentId = async (purpose: string) =>
      (
        await query<{ id: string }>(
          "SELECT message_id AS id FROM email_sends WHERE purpose = $1 ORDER BY id DESC LIMIT 1",
          [purpose],
        )
      )[0].id;
    const request = new Request("https://pauseai.uk/api/cron/read-gmail", { method: "POST" });
    const bounce = async (purpose: string, address: string) =>
      handleDeliveryProblem(
        { address, messageId: await sentId(purpose), kind: "hard", reason: "No such user", canReset: true },
        request,
      );
    await bounce("second-send", MP);
    await bounce("second-send-copy", JANE);
    expect((await statuses()).slice(-2)).toEqual(["second_bounced", "second_copy_bounced"]);
    expect(await query("SELECT address FROM email_blocks ORDER BY address")).toEqual([
      { address: JANE },
      { address: MP },
    ]);
  });
});
