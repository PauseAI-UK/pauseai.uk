import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import {
  bounceProblem,
  complaintProblem,
  deliveryProblem,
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

describe("deliveryProblem", () => {
  it("is a hard bounce when Postmark suppressed the address, with its reason, and whether it can be reset", () => {
    expect(
      deliveryProblem({
        RecordType: "Bounce",
        MessageID: "msg-1",
        Type: "HardBounce",
        Description: "Unknown user",
        Email: "Test-MP@parliament.example",
        Inactive: true,
        CanActivate: true,
      }),
    ).toEqual({
      address: "Test-MP@parliament.example",
      messageId: "msg-1",
      kind: "hard",
      reason: "Unknown user",
      canReset: true,
      details: { type: "HardBounce" },
    });
  });

  it("is a soft bounce when Postmark didn't suppress the address", () => {
    expect(deliveryProblem({ RecordType: "Bounce", Type: "SoftBounce", Email: "a@example.org" })).toEqual({
      address: "a@example.org",
      messageId: null,
      kind: "soft",
      reason: "",
      canReset: false,
      details: { type: "SoftBounce" },
    });
  });

  it("is a complaint for a spam complaint", () => {
    expect(deliveryProblem({ RecordType: "SpamComplaint", MessageID: "m", Email: "a@example.org" })).toMatchObject({
      kind: "complaint",
    });
  });

  it("is nothing for other records, or one with no address", () => {
    expect(deliveryProblem({ RecordType: "Delivery", Email: "a@example.org" })).toBeUndefined();
    expect(deliveryProblem({ RecordType: "Bounce", MessageID: "msg-1" })).toBeUndefined();
    expect(deliveryProblem({})).toBeUndefined();
  });

  it("is nothing for an automatic reply, which Postmark reports as a bounce", () => {
    expect(
      deliveryProblem({ RecordType: "Bounce", Type: "AutoResponder", Email: "a@example.org", MessageID: "msg-1" }),
    ).toBeUndefined();
  });
});

describe("bounceProblem and complaintProblem", () => {
  it("read a record of their own type, as the webhook's route hands each its own", () => {
    const record = { MessageID: "m", Email: "a@example.org", Inactive: true };
    expect(bounceProblem({ RecordType: "Bounce", ...record })).toMatchObject({ kind: "hard", messageId: "m" });
    expect(bounceProblem({ RecordType: "Bounce", ...record, Inactive: false })).toMatchObject({ kind: "soft" });
    expect(complaintProblem({ RecordType: "SpamComplaint", ...record })).toMatchObject({ kind: "complaint" });
    // One that names no address is nothing, and so is an automatic reply.
    expect(complaintProblem({ RecordType: "SpamComplaint" })).toBeUndefined();
    expect(bounceProblem({ RecordType: "Bounce", Type: "AutoResponder", ...record })).toBeUndefined();
  });
});
