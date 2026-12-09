import { describe, expect, it } from "vitest";
import { requestHost, siteFor, TREATY_HOST_PATTERN, TREATY_HOSTS } from "./site-hosts";

const at = (host?: string) => new Headers(host === undefined ? {} : { host });

describe("siteFor", () => {
  it("is the treaty's for AI Treaty Now's addresses, whatever their case or port", () => {
    expect(siteFor(at("aitreaty.now"))).toBe("treaty");
    expect(siteFor(at("www.aitreaty.now"))).toBe("treaty");
    expect(siteFor(at("AITreaty.Now:443"))).toBe("treaty");
  });

  it("is PauseAI UK's for its addresses", () => {
    expect(siteFor(at("pauseai.uk"))).toBe("pauseai-uk");
    expect(siteFor(at("www.pauseai.uk"))).toBe("pauseai-uk");
  });

  it("is both for any other address, or none", () => {
    expect(siteFor(at("deploy-preview-1--pauseaiuk.netlify.app"))).toBe("both");
    expect(siteFor(at("localhost:3000"))).toBe("both");
    expect(siteFor(at())).toBe("both");
  });

  it("goes by the Host alone, never a forwarded host someone could send", () => {
    expect(siteFor(new Headers({ host: "pauseai.uk", "x-forwarded-host": "aitreaty.now" }))).toBe("pauseai-uk");
    expect(requestHost(at("Localhost:3000"))).toBe("localhost");
  });

  it("gives next.config.ts a pattern that matches each of AI Treaty Now's hosts and nothing around them", () => {
    const pattern = new RegExp(`^${TREATY_HOST_PATTERN}$`);
    for (const host of TREATY_HOSTS) expect(pattern.test(host)).toBe(true);
    expect(pattern.test("notaitreaty.now")).toBe(false);
    expect(pattern.test("aitreaty.now.example.com")).toBe(false);
  });
});
