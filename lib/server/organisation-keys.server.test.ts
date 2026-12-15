import { afterEach, beforeEach, expect, inject, it, vi } from "vitest";
import { TREATY_ORGANISATION } from "@/lib/organisations";
import { describeWithDatabase, MAKES_DATABASES, useTestDatabase } from "@/tests/database";
import { requestCookies } from "@/tests/next-headers";
import { closeDb, query } from "@/lib/server/db.server";
import { FLOW_DATABASE_COOKIE } from "@/lib/server/fixtures/fixture-env.mjs";
import { inOrganisation } from "@/lib/server/organisation.server";
import {
  environmentKey,
  forgetKeys,
  keySource,
  organisationKey,
  pasteKey,
} from "@/lib/server/organisation-keys.server";
import { KEY_SERVICES, variableOf } from "@/lib/keys/keys";
import { copyDatabase, dropDatabase } from "@/scripts/fresh-database.mjs";

// The keys from the table, as the site reads them, not the environment's alone, as every other test does.
vi.unmock("@/lib/server/organisation-keys.server");
// The request's cookies, which name a storyboard flow's database in a fixture build.
vi.mock("next/headers", () => import("@/tests/next-headers"));

const KEY = Buffer.alloc(32, 2).toString("base64");

/** Does `work` as AI Treaty Now. */
const atTreaty = <T>(work: () => Promise<T>) => inOrganisation(TREATY_ORGANISATION, work);

beforeEach(() => {
  vi.stubEnv("ORG_KEYS_KEY", KEY);
  vi.stubEnv("LUMA_API_KEY", "from-netlify");
  vi.stubEnv("LUMA_WEBHOOK_SECRET", "");
});
afterEach(() => {
  vi.unstubAllEnvs();
  forgetKeys();
});

describeWithDatabase("organisations' keys", () => {
  useTestDatabase();

  it("are the environment's where an organisation reads it, until one is pasted, which is kept encrypted and logged", async () => {
    expect(await organisationKey("luma")).toBe("from-netlify");
    expect(await keySource("luma")).toEqual({ from: "environment" });
    // Nothing in the environment, and nothing pasted.
    expect(await organisationKey("luma-webhook")).toBeUndefined();
    expect(await keySource("luma-webhook")).toEqual({ from: "none" });

    await pasteKey("luma", "pasted-key", "admin@pauseai.uk");
    expect(await organisationKey("luma")).toBe("pasted-key");
    expect(await keySource("luma")).toMatchObject({ from: "pasted", by: "admin@pauseai.uk" });
    const [row] = await query<{ secret: Buffer }>("SELECT secret FROM organisation_keys");
    expect(row.secret.toString("utf8")).not.toContain("pasted-key");
    expect(await query("SELECT actor, action, details FROM audit_log")).toEqual([
      { actor: "admin@pauseai.uk", action: "set organisation key", details: { service: "luma" } },
    ]);

    await pasteKey("luma", "newer-key", "jo@pauseai.uk");
    expect(await organisationKey("luma")).toBe("newer-key");
    expect(await keySource("luma")).toMatchObject({ from: "pasted", by: "jo@pauseai.uk" });
  });

  it("are each read from the environment by the variable its service names", async () => {
    for (const service of KEY_SERVICES) vi.stubEnv(variableOf(service), `the ${service} key`);
    for (const service of KEY_SERVICES) {
      expect(environmentKey(service), service).toBe(`the ${service} key`);
      expect(await organisationKey(service), service).toBe(`the ${service} key`);
    }
  });

  it("are another organisation's own, never the environment's where it doesn't read that", async () => {
    await pasteKey("luma", "pauseai-uk-key", "admin@pauseai.uk");
    expect(await atTreaty(() => organisationKey("luma"))).toBeUndefined();
    expect(await atTreaty(() => keySource("luma"))).toEqual({ from: "none" });
    await atTreaty(() => pasteKey("luma", "treaty-key", "admin@pauseai.uk"));
    expect(await atTreaty(() => organisationKey("luma"))).toBe("treaty-key");
    expect(await organisationKey("luma")).toBe("pauseai-uk-key");
  });

  it("are read once a minute, and afresh once one is pasted", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    expect(await organisationKey("luma")).toBe("from-netlify");
    vi.stubEnv("LUMA_API_KEY", "changed");
    expect(await organisationKey("luma")).toBe("from-netlify");
    vi.advanceTimersByTime(61_000);
    expect(await organisationKey("luma")).toBe("changed");
    await pasteKey("luma", "pasted", "admin@pauseai.uk");
    expect(await organisationKey("luma")).toBe("pasted");
    vi.useRealTimers();
  });

  it(
    "are each storyboard flow's own, in a fixture build, as each flow has its own database",
    MAKES_DATABASES,
    async () => {
      const flow = `pauseai_sb_keys_${process.pid}`;
      vi.stubEnv("DATA_FIXTURES", "1");
      copyDatabase(flow, inject("templateDatabase"));
      try {
        // One flow pastes AI Treaty Now's key, and reads it.
        await atTreaty(() => pasteKey("luma", "treaty-key", "admin@pauseai.uk"));
        expect(await atTreaty(() => organisationKey("luma"))).toBe("treaty-key");
        // Another, at once, has none.
        requestCookies.set(FLOW_DATABASE_COOKIE, flow);
        expect(await atTreaty(() => organisationKey("luma"))).toBeUndefined();
      } finally {
        requestCookies.clear();
        await closeDb();
        dropDatabase(flow);
      }
    },
  );

  it("can't be read with another ORG_KEYS_KEY", async () => {
    await pasteKey("luma", "pasted-key", "admin@pauseai.uk");
    forgetKeys();
    vi.stubEnv("ORG_KEYS_KEY", Buffer.alloc(32, 3).toString("base64"));
    await expect(organisationKey("luma")).rejects.toThrow();
  });
});
