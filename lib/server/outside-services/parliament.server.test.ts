import { expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { memberUrl, parliamentMembersUrl } from "@/lib/politicians/parliament";
import { OutsideFailure } from "./outside-failure.server";
import { parliamentJson } from "./parliament.server";

const LISTS = "https://data.parliament.uk/membersdataplatform/services/mnis/members/query/:query/Addresses/";

it("reads an answer past the byte-order mark Parliament starts its JSON with", async () => {
  expect(await parliamentJson(parliamentMembersUrl("Lords"))).toHaveProperty("Members");
});

it("waits and tries again when Parliament is busy", async () => {
  let calls = 0;
  server.use(
    http.get(LISTS, () =>
      ++calls === 1 ? new HttpResponse(null, { status: 429, headers: { "Retry-After": "0" } }) : undefined,
    ),
    http.get(memberUrl(7), () =>
      ++calls === 3 ? new HttpResponse(null, { status: 503, headers: { "Retry-After": "0" } }) : undefined,
    ),
  );
  expect(await parliamentJson(parliamentMembersUrl("Commons"))).toHaveProperty("Members");
  expect(await parliamentJson(memberUrl(7))).toHaveProperty("value");
  expect(calls).toBe(4);
});

it("gives up after five busy answers, waiting longer each time without Retry-After, and at once on another failure", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout"] });
  let calls = 0;
  server.use(http.get(memberUrl(8), () => (calls++, new HttpResponse(null, { status: 429 }))));
  const failed = expect(parliamentJson(memberUrl(8))).rejects.toThrow("Parliament answered 429");
  await vi.runAllTimersAsync();
  await failed;
  vi.useRealTimers();
  expect(calls).toBe(5);
  server.use(http.get(LISTS, () => new HttpResponse(null, { status: 500 })));
  await expect(parliamentJson(parliamentMembersUrl("Commons"))).rejects.toThrow("Parliament answered 500");
});

it("fails as Parliament's for a page of HTML in place of its JSON, even with a 200", async () => {
  server.use(http.get(memberUrl(9), () => HttpResponse.html("<html><body>Down for maintenance</body></html>")));
  const failed = await parliamentJson(memberUrl(9)).catch((error: unknown) => error);
  expect(failed).toBeInstanceOf(OutsideFailure);
  expect(failed).toMatchObject({ service: "parliament", kind: "refused", status: 200 });
});
