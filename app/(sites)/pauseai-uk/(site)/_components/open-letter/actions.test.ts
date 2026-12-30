import { afterEach, expect, it, vi } from "vitest";
import type { SigningInput } from "@/lib/open-letters/open-letters";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";
import { expectRedirect } from "@/tests/next-headers";
import { notifications } from "@/tests/notifications";
import { askToSignNow, signNow } from "./actions";

const jane: SigningInput = {
  name: "Jane Smith",
  email: "js123@cam.ac.uk",
  college: "Newnham",
  role: "undergraduate",
  showName: false,
  consent: false,
  utmSource: "",
  turnstileToken: "",
};

afterEach(() => vi.unstubAllEnvs());

describeWithDatabase("the open letters' actions", () => {
  useTestDatabase();

  it("email a link, then sign with it and go to the letter", async () => {
    const sent = await notifications();
    expect(await askToSignNow("cambridge", jane)).toEqual({ ok: true, sent: jane.email });
    const token = /\/cambridge\/open-letter\/sign\/([\w-]+)/.exec(sent[0].TextBody)![1];
    expect(await expectRedirect(() => signNow("cambridge", token))).toBe("/cambridge/open-letter?signed=1");
    expect(await signNow("cambridge", "another")).toEqual({ ok: false, reason: "link-expired" });
  });

  it("refuse a letter there isn't, and whatever else isn't as the form sends it", async () => {
    expect(await askToSignNow("oxford", jane)).toEqual({ ok: false, reason: "not-sent" });
    expect(await signNow("oxford", "token")).toEqual({ ok: false, reason: "link-expired" });
    const broken = { ...jane, name: { first: "Jane" } } as unknown as SigningInput;
    expect(await askToSignNow("cambridge", broken)).toMatchObject({ reason: "invalid", fields: { name: "wrong" } });
  });

  it("wait for the spam check", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "secret");
    vi.stubEnv("TURNSTILE_SITE_KEY", "site");
    expect(await askToSignNow("cambridge", jane)).toEqual({ ok: false, reason: "spam-wait" });
  });
});
