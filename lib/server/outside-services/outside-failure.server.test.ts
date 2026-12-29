import { describe, expect, it } from "vitest";
import { z } from "zod";
import { describeError } from "@/lib/server/problems.server";
import {
  kindOfStatus,
  notSet,
  OutsideFailure,
  outsideJson,
  readShape,
  refusal,
  retryAfterOf,
  shaped,
} from "./outside-failure.server";

it("says what kind of failure a status is, by itself", () => {
  expect([429, 401, 403, 404, 400, 500, 503].map(kindOfStatus)).toEqual([
    "rate-limited",
    "unauthorised",
    "unauthorised",
    "not-found",
    "refused",
    "server-error",
    "server-error",
  ]);
});

it("reads the seconds to wait from Retry-After, when the answer says", () => {
  const answer = (after?: string) =>
    new Response(null, { status: 429, headers: after === undefined ? {} : { "retry-after": after } });
  expect(retryAfterOf(answer("30"))).toBe(30);
  expect(retryAfterOf(answer())).toBeUndefined();
  expect(retryAfterOf(answer(""))).toBeUndefined();
  expect(retryAfterOf(answer("Wed, 21 Oct 2026 07:28:00 GMT"))).toBeUndefined();
});

it("writes a failure's words from its parts, whichever service it was", () => {
  expect(new OutsideFailure("luma", "unreachable").message).toBe("Luma couldn't be reached");
  expect(new OutsideFailure("gmail", "timeout").message).toBe("Gmail didn't answer in time");
  expect(new OutsideFailure("geonames", "unreadable", { said: "No US.txt" }).message).toBe(
    "GeoNames gave an answer that can't be read: No US.txt",
  );
  expect(new OutsideFailure("postmark", "refused", { status: 422, said: "Bad address" }).message).toBe(
    "Postmark answered 422: Bad address",
  );
  expect(new OutsideFailure("civicrm", "refused", { said: "Not a list" }).message).toBe("CiviCRM refused: Not a list");
  expect(new OutsideFailure("stripe", "refused").message).toBe("Stripe refused");
  expect(
    new OutsideFailure("luma", "not-found", { status: 404, asked: "/v1/event/get", said: "No event" }).message,
  ).toBe("Luma answered 404 for /v1/event/get: No event");
  expect(new OutsideFailure("stripe", "refused", { status: 500, message: "In its own words" }).message).toBe(
    "In its own words",
  );
});

it("has the same fields whichever service failed, with no answer's status as 0", () => {
  const cause = new TypeError("fetch failed");
  const failed = new OutsideFailure("whatsapp", "rate-limited", {
    status: 429,
    serviceCode: 130429,
    said: "x".repeat(600),
    retryAfter: 60,
    cause,
  });
  expect(failed).toBeInstanceOf(Error);
  expect(failed).toMatchObject({
    name: "OutsideFailure",
    service: "whatsapp",
    kind: "rate-limited",
    status: 429,
    serviceCode: 130429,
    retryAfter: 60,
    cause,
  });
  expect(failed.said).toHaveLength(500);
  expect(new OutsideFailure("luma", "unreachable", { cause })).toMatchObject({ status: 0, said: undefined });
  expect(describeError(new OutsideFailure("luma", "unreachable", { cause }))).toBe(
    "Luma couldn't be reached (fetch failed)",
  );
  class LumaFailure extends OutsideFailure {}
  expect(new LumaFailure("luma", "refused").name).toBe("LumaFailure");
});

it("makes the failure for an answer that isn't ok, and for a key that isn't set", () => {
  const answer = new Response(null, { status: 429, headers: { "retry-after": "12" } });
  expect(refusal("parliament", answer)).toMatchObject({
    service: "parliament",
    kind: "rate-limited",
    status: 429,
    retryAfter: 12,
    message: "Parliament answered 429",
  });
  expect(refusal("luma", new Response(null, { status: 400 }), { said: "No such contact" })).toMatchObject({
    kind: "refused",
    said: "No such contact",
    message: "Luma answered 400: No such contact",
  });
  expect(notSet("luma", "LUMA_API_KEY")).toMatchObject({
    service: "luma",
    kind: "unauthorised",
    status: 0,
    message: "LUMA_API_KEY is not set",
  });
});

it("reads JSON of a shape, with the fields it names alone, and says a service whose body isn't JSON has failed", () => {
  const shape = z.object({ data: z.array(z.string()) });
  expect(outsideJson("stripe", shape, '{"data":["a"],"more":1}')).toEqual({ data: ["a"] });
  const html = "<html>Bad gateway</html>";
  const failure = { service: "stripe", kind: "unreadable", status: 200 };
  expect(() => outsideJson("stripe", shape, html, { status: 200 })).toThrow(
    expect.objectContaining({ ...failure, message: "Stripe answered 200 with a body that isn't JSON" }),
  );
  expect(() => outsideJson("stripe", shape, html)).toThrow("Stripe answered us with a body that isn't JSON");
});

describe("shaped", () => {
  const PERSON = z.object({ email: z.string(), user: z.object({ name: z.string() }) });

  it("names each field that isn't as described, and never the value that's there", () => {
    const body = { email: 5, user: { full_name: "Jane Smith" } };
    const failed = readShape("luma", PERSON, body, { status: 200, asked: "/v1/people" });
    expect(failed).toEqual({ failure: expect.any(OutsideFailure) });
    expect(() => shaped("luma", PERSON, body, { status: 200, asked: "/v1/people" })).toThrow(
      expect.objectContaining({
        service: "luma",
        kind: "unreadable",
        status: 200,
        message:
          "Luma's JSON for /v1/people isn't the shape we read: email: Invalid input: expected string, received number; " +
          "user.name: Invalid input: expected string, received undefined",
      }),
    );
  });

  it("says so of the whole when it's nothing like it, and counts the faults past the first five", () => {
    expect(() => shaped("luma", PERSON, null)).toThrow(
      "Luma's JSON isn't the shape we read: the whole: Invalid input: expected object, received null",
    );
    expect(() => shaped("luma", z.array(z.string()), [1, 2, 3, 4, 5, 6, 7])).toThrow(/ 4: [^;]*; and 2 more$/);
  });

  it("names the fields that keep it from the closest of a union's shapes, wherever the union is", () => {
    const sent = z.union([
      z.object({ ok: z.literal(true), id: z.string() }),
      z.object({ why: z.string(), code: z.string() }),
    ]);
    expect(() => shaped("luma", z.object({ sends: z.array(sent) }), { sends: [{ ok: true }] })).toThrow(
      /shape we read: sends\.0\.id: Invalid input: expected string, received undefined$/,
    );
  });
});
