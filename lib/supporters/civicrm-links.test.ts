import { describe, expect, it } from "vitest";
import { civicrmContactHref } from "./civicrm-links";

describe("civicrmContactHref", () => {
  it("is the contact's page in CiviCRM", () => {
    expect(civicrmContactHref(5730)).toBe("https://crm.pauseai.info/civicrm/contact/view?reset=1&cid=5730");
  });
});
