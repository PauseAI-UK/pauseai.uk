import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { inRun } from "@/lib/server/run-store.server";
import { checkNotSpam } from "./turnstile.server";
import { turnstileProblems } from "./turnstile-copy";

const VERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

beforeEach(() => {
  vi.stubEnv("TURNSTILE_SECRET_KEY", "0x4AAAAAAA-real-looking");
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "info").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const check = (token?: string) => checkNotSpam({ turnstileToken: token });

describe("checkNotSpam", () => {
  it("drops a filled-in honeypot without asking Turnstile", async () => {
    server.use(http.post(VERIFY, () => HttpResponse.error()));
    expect(await checkNotSpam({ nickname: "bot", turnstileToken: "t" })).toEqual({ drop: true });
  });

  it("passes a token Turnstile accepts, sending it with the secret", async () => {
    let body = "";
    server.use(
      http.post(VERIFY, async ({ request }) => {
        body = await request.text();
        return HttpResponse.json({ success: true, hostname: "localhost" });
      }),
    );
    expect(await check("token-1")).toEqual({ drop: false });
    expect(new URLSearchParams(body).get("response")).toBe("token-1");
    expect(new URLSearchParams(body).get("secret")).toBe("0x4AAAAAAA-real-looking");
  });

  it("passes when Turnstile doesn't name a host", async () => {
    server.use(http.post(VERIFY, () => HttpResponse.json({ success: true })));
    expect(await check("t")).toEqual({ drop: false });
  });

  it("passes a token Turnstile issued for another host", async () => {
    server.use(http.post(VERIFY, () => HttpResponse.json({ success: true, hostname: "pauseai.uk" })));
    expect(await check("t")).toEqual({ drop: false });
  });

  it("refuses a token Turnstile rejects", async () => {
    server.use(
      http.post(VERIFY, () => HttpResponse.json({ success: false, "error-codes": ["invalid-input-response"] })),
    );
    expect(await check("t")).toEqual({ drop: false, reason: "spam-failed" });
  });

  it("asks the sender to wait when there's no token yet", async () => {
    expect(await check(undefined)).toEqual({ drop: false, reason: "spam-wait" });
  });

  it("fails when Turnstile can't be reached", async () => {
    server.use(http.post(VERIFY, () => HttpResponse.error()));
    expect(await check("t")).toEqual({ drop: false, reason: "spam-unreachable" });
  });

  it("fails as unreachable, and reports it, when Turnstile answers with an error, whatever its body says", async () => {
    server.use(http.post(VERIFY, () => HttpResponse.json({ success: false, "error-codes": [] }, { status: 500 })));
    expect(
      await inRun(async (run) => ({
        check: await check("t"),
        reported: run.problems.map((problem) => problem.code),
      })),
    ).toEqual({
      check: { drop: false, reason: "spam-unreachable" },
      reported: [turnstileProblems.turnstileDown().code],
    });
  });

  it("is skipped when neither key is set", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "");
    expect(await check(undefined)).toEqual({ drop: false });
    expect(console.info).toHaveBeenCalledWith("Turnstile keys are not set, so the spam check was skipped");
  });

  it("fails closed with a site key but no secret, or with a test secret", async () => {
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "0x4AAAAAAA-site");
    vi.stubEnv("TURNSTILE_SECRET_KEY", "");
    expect(await check("t")).toEqual({ drop: false, reason: "spam-unavailable" });
    vi.stubEnv("TURNSTILE_SECRET_KEY", "1x0000000000000000000000000000000AA");
    expect(await check("t")).toEqual({ drop: false, reason: "spam-misconfigured" });
  });

  it("in development, allows no secret and a test secret", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("TURNSTILE_SECRET_KEY", "");
    expect(await check(undefined)).toEqual({ drop: false });
    expect(console.info).not.toHaveBeenCalled();
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "1x00000000000000000000AA");
    expect(await check(undefined)).toEqual({ drop: false });
    vi.stubEnv("TURNSTILE_SECRET_KEY", "1x0000000000000000000000000000000AA");
    expect(await check("t")).toEqual({ drop: false });
  });
});
