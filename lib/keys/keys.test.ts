import { describe, expect, it } from "vitest";
import { jobOfOutside, lumaWebhookAddress, servicesByOutside, servicesOf, variableOf } from "./keys";
import { PAUSEAI_UK_ORGANISATION, TREATY_ORGANISATION } from "@/lib/organisations";

describe("the keys an organisation keeps", () => {
  it("are those its jobs need, each outside service's together", () => {
    expect(servicesOf(TREATY_ORGANISATION)).toEqual(["luma", "luma-webhook"]);
    expect(servicesByOutside(PAUSEAI_UK_ORGANISATION)).toEqual([["luma", ["luma", "luma-webhook"]]]);
    expect(servicesOf({ ...TREATY_ORGANISATION, jobs: ["tidy-logs"] })).toEqual([]);
  });

  it("each fall back on a variable, and are used by a job", () => {
    expect(variableOf("luma")).toBe("LUMA_API_KEY");
    expect(variableOf("luma-webhook")).toBe("LUMA_WEBHOOK_SECRET");
    expect(jobOfOutside("luma")).toBe("import-luma");
  });

  it("send Luma's webhook to the organisation's own address", () => {
    expect(lumaWebhookAddress(PAUSEAI_UK_ORGANISATION)).toBe("https://pauseai.uk/api/luma/webhook");
    expect(lumaWebhookAddress(TREATY_ORGANISATION)).toBe("https://aitreaty.now/api/luma/webhook");
  });
});
