import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { server, takeUnanswered } from "./msw";

describe("a request in a test", () => {
  it("fails, and is noted, where no fixture answers it, so none reaches the internet", async () => {
    await expect(fetch("https://example.com/nowhere", { method: "POST", body: "a" })).rejects.toThrow();
    expect(takeUnanswered()).toEqual(["POST https://example.com/nowhere"]);
    expect(takeUnanswered()).toEqual([]);
  });

  it("is answered by the test's own handler, or the service's fixture, and noted by neither", async () => {
    server.use(http.get("https://example.com/", () => HttpResponse.text("here")));
    expect(await (await fetch("https://example.com/")).text()).toBe("here");
    expect((await fetch("https://api.postcodes.io/postcodes/SW1A1AA")).status).toBe(200);
    expect(takeUnanswered()).toEqual([]);
  });
});
