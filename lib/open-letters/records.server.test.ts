import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { http, HttpResponse } from "msw";
import { afterEach, expect, it, vi } from "vitest";
import { OPEN_LETTERS } from "@/lib/content/pauseai-uk/open-letters";
import { openLetterCopy as copy } from "@/lib/content/pauseai-uk/open-letters/copy";
import { query } from "@/lib/server/db.server";
import { addRow, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { server } from "@/tests/fixtures/msw";
import { notifications } from "@/tests/notifications";
import type { SigningInput } from "./open-letters";
import {
  askToSign,
  deleteExpiredRequests,
  EMAILS_A_DAY,
  linkWorks,
  sign,
  signaturesOf,
  signaturesOn,
} from "./records.server";

const letter = OPEN_LETTERS.cambridge;
const JANE = "js123@cam.ac.uk";
const jane: SigningInput = {
  name: "Jane Smith",
  email: JANE,
  college: "Newnham",
  role: "undergraduate",
  showName: true,
  consent: true,
  utmSource: "",
  turnstileToken: "",
};

/** The token of the link in an email. */
const tokenIn = (body: string) => /\/sign\/([\w-]+)/.exec(body)![1];
const count = async (table: "open_letter_requests" | "form_entries" | "supporters") =>
  (await query<{ n: number }>(`SELECT count(*)::int AS n FROM ${table}`))[0].n;

afterEach(() => vi.unstubAllEnvs());

describeWithDatabase("signing an open letter", () => {
  useTestDatabase();

  it("emails a link, and keeps nobody as a supporter until it's used", async () => {
    const sent = await notifications();
    expect(await askToSign(letter, jane)).toEqual({ ok: true, sent: JANE });
    expect(sent.map(({ To, Subject }) => [To, Subject])).toEqual([[JANE, copy.linkEmail.subject("Cambridge")]]);
    // The form can send this to anyone, so it carries nothing they typed.
    expect(sent[0].TextBody).not.toContain("Jane");
    expect(await count("supporters")).toBe(0);
    expect(await signaturesOn(letter)).toEqual({ count: 0, named: [] });

    const token = tokenIn(sent[0].TextBody);
    expect(await linkWorks(letter, token)).toBe(true);
    expect(await sign(letter, token)).toEqual({ ok: true });
    expect(await signaturesOn(letter)).toEqual({
      count: 1,
      named: [{ number: 1, name: "Jane Smith", college: "Newnham" }],
    });
    expect(await query("SELECT form, email, contact_consent FROM form_entries")).toEqual([
      { form: "cambridge-open-letter", email: JANE, contact_consent: true },
    ]);
    const [{ id }] = await query<{ id: number }>("SELECT id::int AS id FROM supporters");
    expect(await signaturesOf(id)).toEqual([
      {
        form: "cambridge-open-letter",
        at: expect.any(Date),
        college: "Newnham",
        role: "undergraduate",
        showName: true,
      },
    ]);
    // Opened again, as when a mail system opened it first, it thanks them and signs nothing more.
    expect(await sign(letter, token)).toEqual({ ok: true });
    expect(await count("form_entries")).toBe(1);
  });

  it("makes the same link each time in a fixture build, and another for a second request", async () => {
    vi.stubEnv("DATA_FIXTURES", "1");
    vi.stubEnv("OUTBOX_DIR", mkdtempSync(join(tmpdir(), "open-letter-")));
    await askToSign(letter, jane);
    await askToSign(letter, jane);
    const [first, second] = await query<{ token_hash: string }>("SELECT token_hash FROM open_letter_requests");
    expect(first.token_hash).not.toBe(second.token_hash);
  });

  it("counts someone who didn't ask to be named, and gives the page nothing else of them", async () => {
    const sent = await notifications();
    await askToSign(letter, { ...jane, showName: false });
    await sign(letter, tokenIn(sent[0].TextBody));
    expect(await signaturesOn(letter)).toEqual({ count: 1, named: [] });
  });

  it("signs once for an address, whichever of its links are used at once", async () => {
    const sent = await notifications();
    await askToSign(letter, jane);
    await askToSign(letter, jane);
    const tokens = sent.map(({ TextBody }) => tokenIn(TextBody));
    expect(new Set(tokens).size).toBe(2);
    const answers = await Promise.all(tokens.map((token) => sign(letter, token)));
    expect(answers).toEqual([{ ok: true }, { ok: true }]);
    expect(await count("form_entries")).toBe(1);
  });

  it("answers the same for an address that has signed", async () => {
    const sent = await notifications();
    await askToSign(letter, jane);
    await sign(letter, tokenIn(sent[0].TextBody));
    expect(await askToSign(letter, jane)).toEqual({ ok: true, sent: JANE });
    expect(sent[1].Subject).toBe(sent[0].Subject);
  });

  it("stops emailing an address after a few in a day, answering the same", async () => {
    const sent = await notifications();
    for (let i = 0; i <= EMAILS_A_DAY; i++) expect(await askToSign(letter, jane)).toEqual({ ok: true, sent: JANE });
    expect(sent).toHaveLength(EMAILS_A_DAY);
  });

  it("refuses a form with faults, emailing no one", async () => {
    const sent = await notifications();
    expect(await askToSign(letter, { ...jane, email: "jane@example.com" })).toEqual({
      ok: false,
      reason: "invalid",
      fields: { email: "wrong" },
    });
    expect(sent).toEqual([]);
  });

  it("says when the email couldn't be sent", async () => {
    await notifications();
    await addRow("email_blocks", {
      address: "sam@cam.ac.uk",
      problem_id: (await addRow("email_problems", { address: "sam@cam.ac.uk", reason: "gone", can_reset: true })).id,
    });
    expect(await askToSign(letter, { ...jane, email: "sam@cam.ac.uk" })).toEqual({ ok: false, reason: "not-sent" });
  });

  it("says to look for an email that may have gone", async () => {
    await notifications();
    server.use(http.post("https://api.postmarkapp.com/email", () => HttpResponse.error()));
    expect(await askToSign(letter, jane)).toEqual({ ok: true, sent: JANE });
  });

  it("signs nothing with a link that has run out, and deletes it", async () => {
    const sent = await notifications();
    await askToSign(letter, jane);
    expect(await deleteExpiredRequests()).toBe(0);
    await query("UPDATE open_letter_requests SET expires_at = now() - interval '1 minute'");
    const token = tokenIn(sent[0].TextBody);
    expect(await linkWorks(letter, token)).toBe(false);
    expect(await sign(letter, token)).toEqual({ ok: false, reason: "link-expired" });
    expect(await deleteExpiredRequests()).toBe(1);
  });
});
