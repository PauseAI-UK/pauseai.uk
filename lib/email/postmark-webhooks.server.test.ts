import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import {
  bounceProblem,
  complaintProblem,
  isAutoResponder,
  isPostmark,
  signedByPostmark,
} from "./postmark-webhooks.server";

const basic = (credentials: string) => `Basic ${Buffer.from(credentials).toString("base64")}`;
const withAuth = (authorization?: string) =>
  new Request("https://pauseai.uk/api/postmark/bounce", { headers: authorization ? { authorization } : {} });

beforeEach(() => {
  vi.stubEnv("POSTMARK_WEBHOOK_USER", "postmark");
  vi.stubEnv("POSTMARK_WEBHOOK_PASSWORD", "hunter2");
});
afterEach(() => vi.unstubAllEnvs());

describe("isPostmark", () => {
  it("accepts only our username and password", async () => {
    expect(await isPostmark(withAuth(basic("postmark:hunter2")))).toBe(true);
    expect(await isPostmark(withAuth(basic("postmark:hunter3")))).toBe(false);
    expect(await isPostmark(withAuth(basic("postmark:hunter")))).toBe(false);
    expect(await isPostmark(withAuth())).toBe(false);
  });

  it("accepts nothing until the credentials are set", async () => {
    vi.stubEnv("POSTMARK_WEBHOOK_PASSWORD", "");
    expect(await isPostmark(withAuth(basic("postmark:")))).toBe(false);
  });
});

describe("signedByPostmark", () => {
  it("names the organisation whose username and password a call carries, and none for others", async () => {
    // Every organisation reads its keys from the environment in a unit test, so the first is the one named.
    expect(await signedByPostmark(withAuth(basic("postmark:hunter2")))).toEqual({
      organisation: PAUSEAI_UK_ORGANISATION,
    });
    expect(await signedByPostmark(withAuth(basic("postmark:hunter3")))).toBeUndefined();
  });
});

/** A bounce's record, as Postmark sends it. */
const BOUNCE = {
  RecordType: "Bounce" as const,
  ID: 42,
  MessageID: "msg-1",
  Type: "HardBounce",
  Description: "Unknown user",
  Email: "Test-MP@parliament.example",
  Inactive: true,
  CanActivate: true,
};

describe("bounceProblem", () => {
  it("is a hard bounce when Postmark suppressed the address, with its reason, and whether it can be reset", () => {
    expect(bounceProblem(BOUNCE)).toEqual({
      address: "Test-MP@parliament.example",
      messageId: "msg-1",
      kind: "hard",
      reason: "Unknown user",
      canReset: true,
      details: { type: "HardBounce" },
    });
  });

  it("is a soft bounce when Postmark didn't suppress the address", () => {
    expect(bounceProblem({ ...BOUNCE, Type: "SoftBounce", Inactive: false, CanActivate: false })).toMatchObject({
      kind: "soft",
      canReset: false,
    });
  });
});

it("tells an automatic reply, which Postmark reports as a bounce, from a bounce", () => {
  expect(isAutoResponder({ ...BOUNCE, Type: "AutoResponder" })).toBe(true);
  expect(isAutoResponder(BOUNCE)).toBe(false);
});

describe("complaintProblem", () => {
  it("is a complaint, whether or not Postmark suppressed the address", () => {
    expect(complaintProblem({ ...BOUNCE, RecordType: "SpamComplaint", Type: "SpamComplaint" })).toMatchObject({
      kind: "complaint",
      messageId: "msg-1",
    });
  });
});
