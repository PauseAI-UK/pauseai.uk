import { describe, expect, it, vi } from "vitest";
import { FLOW_DATABASE_COOKIE, FLOW_DATABASE_PREFIX } from "@/lib/server/fixtures/fixture-env.mjs";
import { flowDatabase, inFlowDatabase } from "./flow-database.server";

// The request's cookies, as Next gives them: a flow's database named, until
// the request's scope has gone, as it can partway through work that goes on
// after the response.
const cookies = vi.hoisted(() => vi.fn());
vi.mock("next/headers", () => ({ cookies }));

const FLOW = `${FLOW_DATABASE_PREFIX}abc123`;

/** Has the request's cookies name `values` in turn, a value each call, then be gone, as outside a request. */
function cookiesNaming(...values: string[]) {
  const left = [...values];
  cookies.mockImplementation(async () => {
    const value = left.shift();
    if (value === undefined) throw new Error("`cookies` was called outside a request scope.");
    return { get: (name: string) => (name === FLOW_DATABASE_COOKIE ? { value } : undefined) };
  });
}

describe("flowDatabase", () => {
  it("is the database the cookie names, if a flow may use it, and none outside a request", async () => {
    cookiesNaming(FLOW, "postgres");
    expect(await flowDatabase()).toBe(FLOW);
    expect(await flowDatabase()).toBeUndefined();
    expect(await flowDatabase()).toBeUndefined();
  });

  it("inside inFlowDatabase, is the one named as it began, after the request's cookies have gone", async () => {
    cookiesNaming(FLOW);
    expect(await inFlowDatabase(async () => [await flowDatabase(), await flowDatabase()])).toEqual([FLOW, FLOW]);
    expect(await flowDatabase()).toBeUndefined();
  });

  it("inside inFlowDatabase begun outside a request, is none throughout", async () => {
    cookiesNaming();
    expect(await inFlowDatabase(() => flowDatabase())).toBeUndefined();
  });

  it("inside inFlowDatabase given a request's headers, is the one their cookie names, outside the request's scope", async () => {
    cookiesNaming();
    const naming = (cookie: string | string[] | undefined) =>
      inFlowDatabase(() => flowDatabase(), { headers: { cookie } });
    expect(await naming(`theme=dark; ${FLOW_DATABASE_COOKIE}=${FLOW}`)).toBe(FLOW);
    expect(await naming(["theme=dark", `${FLOW_DATABASE_COOKIE}=${FLOW}`])).toBe(FLOW);
    expect(await naming(`${FLOW_DATABASE_COOKIE}=postgres`)).toBeUndefined();
    expect(await naming(`${FLOW_DATABASE_COOKIE}`)).toBeUndefined();
    expect(await naming(undefined)).toBeUndefined();
  });
});
