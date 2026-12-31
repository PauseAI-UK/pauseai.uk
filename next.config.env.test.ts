import { ALLIANCE_HOST, ALLIANCE_ORIGIN } from "@/lib/site-hosts";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FIXTURE_HOST_HEADER } from "@/lib/server/fixtures/fixture-env.mjs";
import { ALLIANCE_HOST_PATTERN } from "@/lib/site-hosts";

const ON_ALLIANCE = [{ type: "host", value: ALLIANCE_HOST_PATTERN }];

// next.config.ts reads the environment once, when it's loaded, to decide
// where CSP reports go. Each test loads a fresh copy under a given environment.
async function loadConfig(env: { URL?: string; NODE_ENV?: string; DATA_FIXTURES?: string }) {
  vi.resetModules();
  vi.stubEnv("DATA_FIXTURES", env.DATA_FIXTURES ?? "");
  vi.stubEnv("URL", env.URL ?? "");
  if (env.URL === undefined) delete process.env.URL;
  vi.stubEnv("NODE_ENV", env.NODE_ENV ?? "test");
  return (await import("./next.config")).default;
}

/** PauseAI UK's headers on every page, or with `alliance` March to Freeze AI's. */
async function headersFor(env: { URL?: string; NODE_ENV?: string }, alliance = false) {
  const config = await loadConfig(env);
  const [siteWide, freezeWide] = await config.headers!();
  return Object.fromEntries((alliance ? freezeWide : siteWide).headers.map((h) => [h.key, h.value]));
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("a build in a folder of its own", () => {
  it("has a tsconfig of its own too, and any other build the site's", async () => {
    vi.stubEnv("NEXT_DIST_DIR", "");
    const config = await loadConfig({});
    expect([config.distDir, config.typescript?.tsconfigPath]).toEqual([".next", undefined]);
    vi.stubEnv("NEXT_DIST_DIR", ".next-serve");
    const served = await loadConfig({});
    expect([served.distDir, served.typescript?.tsconfigPath]).toEqual([".next-serve", "tsconfig.serve.json"]);
  });
});

describe("CSP reporting endpoint", () => {
  it("uses Netlify's URL for the absolute report-to endpoint", async () => {
    const headers = await headersFor({ URL: "https://deploy-preview-1--pauseai.netlify.app" });
    expect(headers["Reporting-Endpoints"]).toBe(
      'csp-endpoint="https://deploy-preview-1--pauseai.netlify.app/api/csp-report"',
    );
    expect(headers["Content-Security-Policy-Report-Only"]).toContain("report-to csp-endpoint");
  });

  it("falls back to the live site in a production build without URL", async () => {
    const headers = await headersFor({ NODE_ENV: "production" });
    expect(headers["Reporting-Endpoints"]).toBe('csp-endpoint="https://pauseai.uk/api/csp-report"');
  });

  it("uses only the relative report-uri outside production", async () => {
    const headers = await headersFor({ NODE_ENV: "development" });
    expect(headers["Reporting-Endpoints"]).toBeUndefined();
    expect(headers["Content-Security-Policy-Report-Only"]).toContain("report-uri /api/csp-report");
    expect(headers["Content-Security-Policy-Report-Only"]).not.toContain("report-to");
  });
});

describe("March to Freeze AI's headers", () => {
  it("are on its addresses only, as PauseAI UK's and its pages' own are on every other", async () => {
    const config = await loadConfig({});
    const rules = await config.headers!();
    expect(rules[0]).toMatchObject({ source: "/:path*", missing: ON_ALLIANCE });
    expect(rules[1]).toMatchObject({ source: "/:path*", has: ON_ALLIANCE });
    const pages = ["/tools/qr", "/pauseai-uk/tools/qr", "/", "/pauseai-uk"];
    expect(rules.filter((rule) => pages.includes(rule.source) && !rule.has)).toEqual(
      pages.map((source) => expect.objectContaining({ source, missing: ON_ALLIANCE })),
    );
  });

  it("let its QR tool use the camera, at its address and under its folder at any other", async () => {
    const config = await loadConfig({});
    const camera = (await config.headers!()).filter(
      (rule) => !rule.missing && rule.headers[0].value.startsWith("camera=(self)"),
    );
    expect(camera.map(({ source, has }) => ({ source, has }))).toEqual([
      { source: "/tools/qr", has: ON_ALLIANCE },
      { source: "/safeai-us/tools/qr", has: undefined },
    ]);
  });

  it("let PauseAI UK's QR tool use the camera and its home page the location, at the page's address and its path in the app", async () => {
    const config = await loadConfig({});
    const rules = await config.headers!();
    const policy = (source: string) => rules.find((rule) => rule.source === source)?.headers[0].value;
    for (const source of ["/tools/qr", "/pauseai-uk/tools/qr"]) expect(policy(source)).toContain("camera=(self)");
    for (const source of ["/", "/pauseai-uk"]) expect(policy(source)).toContain("geolocation=(self)");
  });

  it("are on a request a header names as its address too, in a build on fixture data alone", async () => {
    const AS_ALLIANCE = [{ type: "header", key: FIXTURE_HOST_HEADER, value: ALLIANCE_HOST_PATTERN }];
    const config = await loadConfig({ DATA_FIXTURES: "1" });
    const rules = await config.headers!();
    expect(rules[0]).toMatchObject({ source: "/:path*", missing: [...ON_ALLIANCE, ...AS_ALLIANCE] });
    expect(rules[1]).toMatchObject({ source: "/:path*", has: ON_ALLIANCE });
    expect(rules[2]).toMatchObject({ source: "/:path*", has: AS_ALLIANCE });
    expect(rules[2].headers).toEqual(rules[1].headers);
    expect(config.env).toMatchObject({ FIXTURE_BUILD: "1" });
    expect((await loadConfig({})).env).toMatchObject({ FIXTURE_BUILD: "" });
  });

  it("report to its own address, under a policy of its own that allows nothing from elsewhere", async () => {
    const headers = await headersFor({ URL: "https://pauseai.uk" }, true);
    expect(headers["Reporting-Endpoints"]).toBe(`csp-endpoint="${ALLIANCE_ORIGIN}/api/csp-report"`);
    const policy = headers["Content-Security-Policy-Report-Only"];
    expect(policy).toContain("report-to csp-endpoint");
    // Nothing from elsewhere but Turnstile, its form's spam check.
    expect(policy.replaceAll("https://challenges.cloudflare.com", "")).not.toMatch(/https:|pauseai/);
    expect(policy).toContain("frame-src https://challenges.cloudflare.com");
    expect(headers["X-Frame-Options"]).toBe("DENY");
  });

  it("report with the relative report-uri alone outside production", async () => {
    const headers = await headersFor({ NODE_ENV: "development" }, true);
    expect(headers["Reporting-Endpoints"]).toBeUndefined();
    expect(headers["Content-Security-Policy-Report-Only"]).not.toContain("report-to");
  });
});

describe("SITE_ORIGIN, for staff login links", () => {
  async function siteOrigin(env: Record<string, string | undefined>) {
    vi.resetModules();
    for (const [key, value] of Object.entries(env)) {
      vi.stubEnv(key, value ?? "");
      if (value === undefined) delete process.env[key];
    }
    return (await import("./next.config")).default.env!.SITE_ORIGIN;
  }

  it("is the live site's URL in production, and a preview's own address elsewhere on Netlify", async () => {
    expect(
      await siteOrigin({
        CONTEXT: "production",
        URL: "https://pauseai.uk",
        DEPLOY_PRIME_URL: "https://main--pauseai.netlify.app",
      }),
    ).toBe("https://pauseai.uk");
    expect(
      await siteOrigin({
        CONTEXT: "deploy-preview",
        URL: "https://pauseai.uk",
        DEPLOY_PRIME_URL: "https://deploy-preview-1--pauseai.netlify.app",
      }),
    ).toBe("https://deploy-preview-1--pauseai.netlify.app");
  });

  it("is empty for a local build", async () => {
    expect(await siteOrigin({ CONTEXT: undefined, DEPLOY_PRIME_URL: undefined })).toBe("");
  });
});

describe("FIXTURE_ORIGINS, each other organisation's address on a build on fixture data", () => {
  async function fixtureOrigins(told: string | undefined) {
    vi.resetModules();
    vi.stubEnv("FIXTURE_ORIGINS", told ?? "");
    if (told === undefined) delete process.env.FIXTURE_ORIGINS;
    return (await import("./next.config")).default.env!.FIXTURE_ORIGINS;
  }

  it("is what the build was told, and nothing for one that wasn't", async () => {
    const told = JSON.stringify({ [ALLIANCE_HOST]: "http://127.0.0.2:4278" });
    expect(await fixtureOrigins(told)).toBe(told);
    expect(await fixtureOrigins(undefined)).toBe("");
  });
});

describe("the checkout and tree a storyboard build names", () => {
  it("are on every response of a build from serve-fixture.mjs, and on no other build's", async () => {
    vi.stubEnv("FIXTURE_CHECKOUT", "/home/jane/pauseai.uk");
    vi.stubEnv("FIXTURE_TREE", "4b825dc642cb6eb9a060e54bf8d69288fbee4904");
    const config = await loadConfig({});
    expect(await config.headers!()).toContainEqual({
      source: "/:path*",
      headers: [
        { key: "X-Fixture-Checkout", value: "/home/jane/pauseai.uk" },
        { key: "X-Fixture-Tree", value: "4b825dc642cb6eb9a060e54bf8d69288fbee4904" },
      ],
    });
    vi.stubEnv("FIXTURE_CHECKOUT", "");
    const names = (await config.headers!()).flatMap((rule) => rule.headers.map((header) => header.key));
    expect(names).not.toContain("X-Fixture-Checkout");
    expect(names).not.toContain("X-Fixture-Tree");
  });

  it("names no tree for a build of a checkout that wasn't told its tree", async () => {
    vi.stubEnv("FIXTURE_CHECKOUT", "/home/jane/pauseai.uk");
    vi.stubEnv("FIXTURE_TREE", undefined);
    const config = await loadConfig({});
    expect(await config.headers!()).toContainEqual({
      source: "/:path*",
      headers: [
        { key: "X-Fixture-Checkout", value: "/home/jane/pauseai.uk" },
        { key: "X-Fixture-Tree", value: "" },
      ],
    });
  });
});
