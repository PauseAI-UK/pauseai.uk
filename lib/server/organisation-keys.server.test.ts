import { afterEach, beforeEach, expect, inject, it, vi } from "vitest";
import { ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { describeWithDatabase, MAKES_DATABASES, useTestDatabase } from "@/tests/database";
import { requestCookies } from "@/tests/next-headers";
import { closeDb, query } from "@/lib/server/db.server";
import { FLOW_DATABASE_COOKIE } from "@/lib/server/fixtures/fixture-env.mjs";
import { inOrganisation } from "@/lib/server/organisation.server";
import {
  environmentKey,
  forgetKeys,
  keySource,
  madeKey,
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

/** Does `work` as Safe AI Alliance US. */
const atAlliance = <T>(work: () => Promise<T>) => inOrganisation(ALLIANCE_ORGANISATION, work);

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
    // Postmark's webhook's user, beside its password.
    vi.stubEnv("POSTMARK_WEBHOOK_USER", "user");
    const expected = (service: string) => `${service === "postmark-webhook" ? "user:" : ""}the ${service} key`;
    for (const service of KEY_SERVICES) {
      expect(environmentKey(service), service).toBe(expected(service));
      expect(await organisationKey(service), service).toBe(expected(service));
    }
  });

  it("take a webhook's user and password from the environment only where it has both", () => {
    vi.stubEnv("POSTMARK_WEBHOOK_USER", "user");
    vi.stubEnv("POSTMARK_WEBHOOK_PASSWORD", "");
    expect(environmentKey("postmark-webhook")).toBeUndefined();
  });

  it("are made once by the site, where it makes them, a user and a random password, and logged", async () => {
    const made = await atAlliance(() => madeKey("postmark-webhook", "admin@pauseai.uk"));
    expect(made).toMatch(/^postmark:[\w-]{32}$/);
    expect(await atAlliance(() => madeKey("postmark-webhook", "jo@pauseai.uk"))).toBe(made);
    expect(await atAlliance(() => keySource("postmark-webhook"))).toMatchObject({
      from: "pasted",
      by: "admin@pauseai.uk",
    });
    expect(await atAlliance(() => query("SELECT actor, action, details FROM audit_log"))).toEqual([
      { actor: "admin@pauseai.uk", action: "make organisation key", details: { service: "postmark-webhook" } },
    ]);
  });

  it("are made the same each time in a fixture build", async () => {
    vi.stubEnv("DATA_FIXTURES", "1");
    expect(await atAlliance(() => madeKey("postmark-webhook", "admin@pauseai.uk"))).toBe(
      "postmark:fixture-made-password",
    );
  });

  it("are made once, when two ask at the same moment", async () => {
    const [one, two] = await atAlliance(() =>
      Promise.all([madeKey("postmark-webhook", "a@pauseai.uk"), madeKey("postmark-webhook", "b@pauseai.uk")]),
    );
    expect(one).toBe(two);
    expect(await atAlliance(() => query("SELECT actor FROM audit_log"))).toHaveLength(1);
  });

  it("are kept as the first made, when one is made after this server last read that there was none", async () => {
    await atAlliance(async () => {
      // The row another server makes, sealed as a pasted key is.
      await pasteKey("postmark-webhook", "postmark:theirs", "a@pauseai.uk");
      const [row] = await query<{ secret: Buffer }>("SELECT secret FROM organisation_keys");
      await query("DELETE FROM organisation_keys");
      await query("DELETE FROM audit_log");
      // This server reads that there's none, and then the other keeps its key.
      expect(await organisationKey("postmark-webhook")).toBeUndefined();
      await query(
        "INSERT INTO organisation_keys (service, secret, set_by) VALUES ('postmark-webhook', $1, 'a@pauseai.uk')",
        [row.secret],
      );
      expect(await madeKey("postmark-webhook", "b@pauseai.uk")).toBe("postmark:theirs");
      expect(await query("SELECT actor FROM audit_log")).toEqual([]);
    });
  });

  it("are the environment's, where an organisation reads that and it has one, rather than made", async () => {
    vi.stubEnv("POSTMARK_WEBHOOK_USER", "user");
    vi.stubEnv("POSTMARK_WEBHOOK_PASSWORD", "pw");
    expect(await madeKey("postmark-webhook", "admin@pauseai.uk")).toBe("user:pw");
    expect(await query("SELECT service FROM organisation_keys")).toEqual([]);
  });

  it("are another organisation's own, never the environment's where it doesn't read that", async () => {
    await pasteKey("luma", "pauseai-uk-key", "admin@pauseai.uk");
    expect(await atAlliance(() => organisationKey("luma"))).toBeUndefined();
    expect(await atAlliance(() => keySource("luma"))).toEqual({ from: "none" });
    await atAlliance(() => pasteKey("luma", "alliance-key", "admin@pauseai.uk"));
    expect(await atAlliance(() => organisationKey("luma"))).toBe("alliance-key");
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
        // One flow pastes Safe AI Alliance US's key, and reads it.
        await atAlliance(() => pasteKey("luma", "alliance-key", "admin@pauseai.uk"));
        expect(await atAlliance(() => organisationKey("luma"))).toBe("alliance-key");
        // Another, at once, has none.
        requestCookies.set(FLOW_DATABASE_COOKIE, flow);
        expect(await atAlliance(() => organisationKey("luma"))).toBeUndefined();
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
