import { ALLIANCE_ORIGIN } from "@/lib/site-hosts";
import { describe, expect, it } from "vitest";
import {
  comesOf,
  thatCome,
  jobOfOutside,
  lumaWebhookAddress,
  postmarkWebhookAddress,
  servicesByOutside,
  servicesOf,
  variableOf,
} from "./keys";
import { PAUSEAI_UK_ORGANISATION, ALLIANCE_ORGANISATION } from "@/lib/organisations";

describe("the keys an organisation keeps", () => {
  it("are those its jobs need, those every organisation needs, and those its texts go by, each outside service's together", () => {
    expect(servicesOf(ALLIANCE_ORGANISATION)).toEqual(["luma", "luma-webhook", "postmark", "postmark-webhook"]);
    expect(servicesByOutside(PAUSEAI_UK_ORGANISATION)).toEqual([
      ["luma", ["luma", "luma-webhook"]],
      ["postmark", ["postmark", "postmark-webhook"]],
      ["whatsapp", ["whatsapp", "whatsapp-account"]],
    ]);
    expect(servicesOf({ ...ALLIANCE_ORGANISATION, lumaCalendar: null })).toEqual(["postmark", "postmark-webhook"]);
  });

  it("each fall back on a variable, and are used by a job, or by every organisation, which no one job is", () => {
    expect(variableOf("luma")).toBe("LUMA_API_KEY");
    expect(variableOf("luma-webhook")).toBe("LUMA_WEBHOOK_SECRET");
    expect(variableOf("postmark")).toBe("POSTMARK_SERVER_TOKEN");
    expect(jobOfOutside("luma")).toBe("import-luma");
    expect(jobOfOutside("postmark")).toBeUndefined();
    expect(variableOf("whatsapp")).toBe("WHATSAPP_TOKEN");
    expect(variableOf("whatsapp-account")).toBe("WHATSAPP_ACCOUNT_ID");
    expect(jobOfOutside("whatsapp")).toBeUndefined();
  });

  it("are pasted, but for a webhook's password, which the site makes, and a webhook's secret, which its service gives", () => {
    expect(comesOf("postmark")).toBe("pasted");
    expect(comesOf("postmark-webhook")).toBe("made");
    expect(comesOf("luma-webhook")).toBe("given");
    expect(thatCome(servicesOf(ALLIANCE_ORGANISATION), "pasted")).toEqual(["luma", "postmark"]);
    expect(thatCome(["luma", "luma-webhook"], "given")).toEqual(["luma-webhook"]);
  });

  it("send Luma's webhook to the organisation's own address", () => {
    expect(lumaWebhookAddress(PAUSEAI_UK_ORGANISATION)).toBe("https://pauseai.uk/api/luma/webhook");
    expect(lumaWebhookAddress(ALLIANCE_ORGANISATION)).toBe(`${ALLIANCE_ORIGIN}/api/luma/webhook`);
  });

  it("send Postmark's webhooks to the organisation's own address", () => {
    expect(postmarkWebhookAddress(ALLIANCE_ORGANISATION)).toBe(`${ALLIANCE_ORIGIN}/api/postmark/bounce`);
  });
});
