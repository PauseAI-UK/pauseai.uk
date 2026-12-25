import { expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { MEMBER_ENDING, memberUrl, Parliament } from "@/lib/politicians/parliament";
import { OutsideFailure } from "./outside-failure.server";
import { parliamentJson } from "./parliament.server";

const [COMMONS, LORDS] = new Parliament().lists;
const LISTS = "https://data.parliament.uk/membersdataplatform/services/mnis/members/query/:query/Addresses/";

it("reads an answer past the byte-order mark Parliament starts its JSON with", async () => {
  expect(await parliamentJson(LORDS.url, LORDS.shape)).toHaveProperty("Members");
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
  expect(await parliamentJson(COMMONS.url, COMMONS.shape)).toHaveProperty("Members");
  expect(await parliamentJson(memberUrl(7), MEMBER_ENDING)).toHaveProperty("value");
  expect(calls).toBe(4);
});

it("fails as Parliament's for a page of HTML in place of its JSON, even with a 200", async () => {
  server.use(http.get(memberUrl(9), () => HttpResponse.html("<html><body>Down for maintenance</body></html>")));
  const failed = await parliamentJson(memberUrl(9), MEMBER_ENDING).catch((error: unknown) => error);
  expect(failed).toBeInstanceOf(OutsideFailure);
  expect(failed).toMatchObject({ service: "parliament", kind: "unreadable", status: 200 });
});
