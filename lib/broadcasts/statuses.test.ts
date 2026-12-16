import { describe, expect, it } from "vitest";
import { neverWentWhy, waitReasonOf } from "./statuses";

describe("why a copy never went", () => {
  it("is a skip reason, why its broadcast stopped, WhatsApp's limit or our cancelling it", () => {
    expect(["blocked", "late", "whatsapp-limit", "cancelled"].map(neverWentWhy)).toEqual([
      "blocked",
      "late",
      "whatsapp-limit",
      "cancelled",
    ]);
  });

  it("is never what a copy that went or was refused has, nor none", () => {
    expect(() => neverWentWhy("gmail")).toThrow("no words for why: gmail");
    expect(() => neverWentWhy(null)).toThrow("no words for why: null");
  });
});

describe("why a broadcast waits, from its wait_reason", () => {
  it("is the reason while it waits, and none once it stopped or waits for nothing", () => {
    expect((["civicrm", "pull", "approval", "limit", "failing", null] as const).map(waitReasonOf)).toEqual([
      "civicrm",
      "pull",
      "approval",
      null,
      null,
      null,
    ]);
  });
});
