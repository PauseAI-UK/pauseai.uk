import { expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { recordProblem } from "@/lib/email/email.server";
import { setStatus } from "@/lib/politicians/records.server";
import { addTestPolitician, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { POST } from "./route";

function lookup(body: unknown) {
  return POST(new Request("http://localhost/api/email-your-mp/lookup", { method: "POST", body: JSON.stringify(body) }));
}

describeWithDatabase("POST /api/email-your-mp/lookup", () => {
  useTestDatabase();

  it("returns the MP, their statuses, and the conditions they meet that a campaign's letter has a part for", async () => {
    const id = await addTestPolitician();
    await setStatus(id, "frontier-ai-letter", { status: "signed", date: null, note: "" }, "jo@pauseai.uk");
    await setStatus(id, "controlai-letter", { status: "signed", date: null, note: "" }, "jo@pauseai.uk");
    const res = await lookup({ postcode: "SW1A 1AA" });
    expect(await res.json()).toEqual({
      ok: true,
      mp: {
        id,
        name: "Polly Placeholder",
        salutation: "Ms Placeholder",
        constituency: "Cities of London and Westminster",
        email: "polly.placeholder.mp@parliament.uk",
        isTest: false,
        unreachable: false,
      },
      statuses: { "frontier-ai-letter": "signed", "controlai-letter": "signed" },
      // The bill's letter thanks those who signed ControlAI's letter; no letter has a part for the other.
      meets: ["controlai-letter:signed"],
      place: { latitude: 51.501009, longitude: -0.141588 },
    });
  });

  it("gives no email for an MP whose address is blocked", async () => {
    await addTestPolitician();
    await recordProblem({
      address: "polly.placeholder.mp@parliament.uk",
      messageId: null,
      kind: "hard",
      reason: "",
      canReset: true,
    });
    expect(await (await lookup({ postcode: "SW1A 1AA" })).json()).toMatchObject({
      ok: true,
      mp: { email: "polly.placeholder.mp@parliament.uk", unreachable: true },
    });
  });

  it("says it doesn't know where the postcode is, if postcodes.io doesn't", async () => {
    await addTestPolitician();
    server.use(
      http.get("https://api.postcodes.io/postcodes/:postcode", () =>
        HttpResponse.json({
          result: {
            latitude: null,
            longitude: null,
            admin_district: null,
            country: "England",
            parliamentary_constituency: "Cities of London and Westminster",
            codes: { parliamentary_constituency: null },
          },
        }),
      ),
    );
    expect(await (await lookup({ postcode: "SW1A 1AA" })).json()).toMatchObject({ ok: true, place: null });
  });

  it("explains a postcode it can't place", async () => {
    const res = await lookup({ postcode: "XX1 1XX" });
    expect(await res.json()).toEqual({ ok: false, reason: "not-found" });
  });

  it("needs a postcode", async () => {
    const res = await POST(new Request("http://localhost/x", { method: "POST", body: "not json" }));
    expect(await res.json()).toEqual({ ok: false, reason: "postcode-required" });
    expect(await (await lookup({ postcode: 5 })).json()).toEqual({ ok: false, reason: "postcode-required" });
  });
});
