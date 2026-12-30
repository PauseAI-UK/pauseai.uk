import { expect, it } from "vitest";
import { supportersCopy } from "./copy";
import { FORMS } from "@/lib/supporters/forms";

it("puts the number in the supporters list's total", () => {
  expect(supportersCopy.supporters.total(7)).toContain("7");
});

it("words a yes from one of our forms as the form does, and from any other source as agreed on it", () => {
  const { reasons, sources, otherSource } = supportersCopy.supporters.detail.permissions;
  expect(reasons.asked("16 Oct 2026", sources["paper-signup"]!, "newsletter", "paper-signup")).toBe(
    FORMS["paper-signup"].yes("16 Oct 2026"),
  );
  expect(reasons.asked("16 Oct 2026", otherSource, "newsletter", "a-form-since-gone")).toContain(otherSource);
  expect(reasons.asked("16 Oct 2026", otherSource)).toContain(otherSource);
});

it("says where no bulk email, or no email, came from but CiviCRM", () => {
  const { reasons } = supportersCopy.supporters.detail.permissions;
  expect(reasons["no-bulk-email"]("2 Nov", "CiviCRM")).toBe("“No bulk emails” in CiviCRM, 2 Nov");
  expect(reasons["no-bulk-email"]("2 Nov", "their contact preferences")).toBe(
    "No bulk email, via their contact preferences, 2 Nov",
  );
  expect(reasons["do-not-email"]("2 Nov", "CiviCRM")).toBe("“Do not email” in CiviCRM, 2 Nov");
  expect(reasons["do-not-email"]("2 Nov", "PauseAI Global's records")).toBe(
    "No email at all, via PauseAI Global's records, 2 Nov",
  );
});
