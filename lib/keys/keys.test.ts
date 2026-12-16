import { describe, expect, it } from "vitest";
import {
  comesOf,
  jobOfOutside,
  lumaWebhookAddress,
  postmarkWebhookAddress,
  servicesByOutside,
  servicesOf,
  variableOf,
} from "./keys";
import { PAUSEAI_UK_ORGANISATION, TREATY_ORGANISATION } from "@/lib/organisations";

describe("the keys an organisation keeps", () => {
  it("are those its jobs need, and those every organisation needs, each outside service's together", () => {
    expect(servicesOf(TREATY_ORGANISATION)).toEqual(["luma", "luma-webhook", "postmark", "postmark-webhook"]);
    expect(servicesByOutside(PAUSEAI_UK_ORGANISATION)).toEqual([
      ["luma", ["luma", "luma-webhook"]],
      ["postmark", ["postmark", "postmark-webhook"]],
    ]);
    expect(servicesOf({ ...TREATY_ORGANISATION, jobs: ["tidy-logs"] })).toEqual(["postmark", "postmark-webhook"]);
  });

  it("each fall back on a variable, and are used by a job, or by every organisation, which no one job is", () => {
    expect(variableOf("luma")).toBe("LUMA_API_KEY");
    expect(variableOf("luma-webhook")).toBe("LUMA_WEBHOOK_SECRET");
    expect(variableOf("postmark")).toBe("POSTMARK_SERVER_TOKEN");
    expect(jobOfOutside("luma")).toBe("import-luma");
    expect(jobOfOutside("postmark")).toBeUndefined();
  });

  it("are pasted, but for a webhook's password, which the site makes", () => {
    expect(comesOf("postmark")).toBe("pasted");
    expect(comesOf("postmark-webhook")).toBe("made");
  });

  it("send Luma's webhook to the organisation's own address", () => {
    expect(lumaWebhookAddress(PAUSEAI_UK_ORGANISATION)).toBe("https://pauseai.uk/api/luma/webhook");
    expect(lumaWebhookAddress(TREATY_ORGANISATION)).toBe("https://aitreaty.now/api/luma/webhook");
  });

  it("send Postmark's webhooks to the organisation's own address, with their user and password in it", () => {
    expect(postmarkWebhookAddress(TREATY_ORGANISATION, "webhook:a:b")).toBe(
      "https://webhook:a%3Ab@aitreaty.now/api/postmark/bounce",
    );
  });
});
