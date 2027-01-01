import { afterEach, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { addRow, addTestPolitician, connectTestGmail, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { query } from "@/lib/server/db.server";
import { GMAIL_DAILY_LIMIT } from "@/lib/email/gmail-accounts.server";
import { gmailLeftToday, sendByGmail } from "./channels.server";
import { parseMime } from "@/lib/email-parsing/mime.server";

describeWithDatabase("sendByGmail", () => {
  useTestDatabase();
  afterEach(() => vi.unstubAllEnvs());

  it("sends a mailing's letter from the account, in the sender's name, logging it as the letter", async () => {
    await connectTestGmail();
    const politician = await addTestPolitician();
    const { id: letterId } = await addRow("letters", {
      kind: "pauseai",
      notable_person_id: politician,
      status: "sending",
    });
    let raw = "";
    server.use(
      http.post("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", async ({ request }) => {
        raw = Buffer.from(((await request.json()) as { raw: string }).raw, "base64url").toString();
        return HttpResponse.json({ id: "g1", threadId: "t1" });
      }),
    );
    const result = await sendByGmail(
      {
        from: { name: "Jo Staff", address: "jo@pauseai.uk" },
        to: { name: "Polly", address: "polly@example.org" },
        subject: "AI",
        html: "<p>Hi</p>",
        text: "Hi",
        attachments: [],
        letterId,
      },
      "mailing",
    );
    expect(result).toMatchObject({ sent: true, id: "g1", threadId: "t1" });
    const headers = parseMime(raw).headers;
    expect([headers.get("from"), headers.get("to")]).toEqual([
      '"Jo Staff" <jo@pauseai.uk>',
      '"Polly" <polly@example.org>',
    ]);
    expect(await query("SELECT purpose, letter_id, sender FROM sends JOIN email_sends ON send_id = id")).toEqual([
      { purpose: "mailing", letter_id: String(letterId), sender: "jo@pauseai.uk" },
    ]);
    // With no name of its own, in the account's.
    await sendByGmail({ ...MESSAGE_TO_POLLY, from: { name: "", address: "jo@pauseai.uk" } }, "mailing-test");
    expect(parseMime(raw).headers.get("from")).toBe("jo@pauseai.uk");
    expect(await query("SELECT letter_id FROM sends WHERE purpose = 'mailing-test'")).toEqual([{ letter_id: null }]);
    // To someone with no name, or one that's nothing once it's made safe for a header: their address alone.
    for (const name of [null, ' "" ']) {
      await sendByGmail({ ...MESSAGE_TO_POLLY, to: { name, address: "polly@example.org" } }, "mailing-test");
      expect(parseMime(raw).headers.get("to")).toBe("polly@example.org");
    }
  });

  it("can send up to the day's limit from an account", async () => {
    expect(await gmailLeftToday("jo@pauseai.uk")).toBe(GMAIL_DAILY_LIMIT);
  });
});

const MESSAGE_TO_POLLY = {
  from: { name: "Jo Staff", address: "jo@pauseai.uk" },
  to: { name: "Polly", address: "polly@example.org" },
  subject: "AI",
  html: "",
  text: "Hi",
  attachments: [],
};
