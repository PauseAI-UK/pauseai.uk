import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";
import { server } from "@/tests/fixtures/msw";
import { startJobFunction, startLumaImport } from "./netlify-functions.server";
import { netlifyFunctionProblems } from "@/lib/server/outside-services/netlify-functions-copy";
import { organisationOfHost, ORGANISATIONS, PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { inOrganisation } from "@/lib/server/organisation.server";
import { organisationFor, pathInApp } from "@/lib/site-hosts";

const BACKGROUND = "https://pauseai.uk/.netlify/functions/run-job-background";

describe("startLumaImport", () => {
  afterEach(() => vi.unstubAllEnvs());

  /** Netlify's build, with its address and our secret, unless `env` says otherwise; and what the call sent. */
  async function start(env: Record<string, string> = {}) {
    vi.stubEnv("DEPLOY_CONTEXT", "deploy-preview");
    vi.stubEnv("SITE_ORIGIN", "https://pauseai.uk");
    vi.stubEnv("CRON_SECRET", "secret");
    for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
    const calls: unknown[] = [];
    server.use(
      http.post(BACKGROUND, async ({ request }) => {
        calls.push([request.headers.get("authorization"), await request.json()]);
        return new HttpResponse(null, { status: 202 });
      }),
    );
    await startLumaImport();
    return calls;
  }

  it("starts the background function on Netlify, with our secret, to import as the schedule would", async () => {
    expect(await start()).toEqual([
      [
        "Bearer secret",
        { job: "import-luma", org: PAUSEAI_UK_ORGANISATION.id, startedBy: "nightly", site: "https://pauseai.uk" },
      ],
    ]);
  });

  it("does nothing in a local build, without the secret, or without the site's address", async () => {
    expect(await start({ DEPLOY_CONTEXT: "local" })).toEqual([]);
    expect(await start({ CRON_SECRET: "" })).toEqual([]);
    expect(await start({ SITE_ORIGIN: "" })).toEqual([]);
  });

  it("reports a refusal, as the next scheduled run copies it anyway", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    server.use(http.post(BACKGROUND, () => new HttpResponse(null, { status: 401 })));
    vi.stubEnv("DEPLOY_CONTEXT", "deploy-preview");
    vi.stubEnv("SITE_ORIGIN", "https://pauseai.uk");
    vi.stubEnv("CRON_SECRET", "secret");
    await startLumaImport();
    expect(error).toHaveBeenCalledWith(netlifyFunctionProblems.lumaImportNotStarted().what, "Netlify answered 401");
  });

  it("never throws when it can't start it, as the next scheduled run does it anyway", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    server.use(http.post(BACKGROUND, () => HttpResponse.error()));
    vi.stubEnv("DEPLOY_CONTEXT", "deploy-preview");
    vi.stubEnv("SITE_ORIGIN", "https://pauseai.uk");
    vi.stubEnv("CRON_SECRET", "secret");
    await expect(startLumaImport()).resolves.toBeUndefined();
    expect(error).toHaveBeenCalled();
  });
});

describe("where a job's function is started", () => {
  afterEach(() => vi.unstubAllEnvs());

  const CRON = "/api/cron/import-luma";

  /** Whether the proxy answers a job's route at `address` with the route itself, not a page of an organisation's folder. */
  function servesCron(address: string): boolean {
    const { host } = new URL(address);
    return pathInApp(organisationFor(host, CRON), CRON, organisationOfHost(host) !== undefined) === CRON;
  }

  it.each(["production", "deploy-preview"])(
    "is an address that serves /api/cron on a %s deploy, as is the one it's told to call back, whichever organisation the run is for",
    async (context) => {
      vi.stubEnv("DEPLOY_CONTEXT", context);
      const own = context === "production" ? "https://pauseai.uk" : "https://deploy-preview-7--pauseaiuk.netlify.app";
      vi.stubEnv("SITE_ORIGIN", own);
      vi.stubEnv("CRON_SECRET", "secret");
      const started: { at: string; start: { org: number; site: string } }[] = [];
      server.use(
        http.post("*/.netlify/functions/run-job-background", async ({ request }) => {
          started.push({ at: request.url, start: (await request.json()) as { org: number; site: string } });
          return new HttpResponse(null, { status: 202 });
        }),
      );
      for (const organisation of ORGANISATIONS) {
        await inOrganisation(organisation, async () => {
          await startJobFunction({ job: "tidy-logs", org: organisation.id, startedBy: "jo@pauseai.uk", marked: true });
          await startLumaImport();
        });
      }
      expect(started.map(({ start }) => start.org)).toEqual(ORGANISATIONS.flatMap(({ id }) => [id, id]));
      expect(started.map(({ at }) => at).filter((at) => !servesCron(at))).toEqual([]);
      // The deploy's own, so a preview's button runs the preview's job.
      expect(started.map(({ start }) => start.site)).toEqual(started.map(() => own));
    },
  );

  it("fails as Netlify's when the function answers without starting", async () => {
    vi.stubEnv("SITE_ORIGIN", "https://pauseai.uk");
    vi.stubEnv("CRON_SECRET", "secret");
    server.use(http.post(BACKGROUND, () => new HttpResponse(null, { status: 200 })));
    expect(
      await startJobFunction({ job: "tidy-logs", org: 1, startedBy: "jo@pauseai.uk" }).catch((error: unknown) => error),
    ).toMatchObject({ service: "netlify", kind: "refused", status: 200 });
  });

  it("is nowhere on a build that doesn't know its own address, where starting it says what isn't set", async () => {
    vi.stubEnv("SITE_ORIGIN", "");
    await expect(startJobFunction({ job: "tidy-logs", org: 1, startedBy: "jo@pauseai.uk" })).rejects.toThrow(
      "SITE_ORIGIN is not set",
    );
  });
});
