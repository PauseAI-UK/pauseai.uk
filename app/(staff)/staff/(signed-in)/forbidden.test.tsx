import { describe, expect, it, vi } from "vitest";
import StaffForbidden from "../_components/shell/StaffForbidden";
import PageForbidden from "./forbidden";

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-staff-path": "/staff/supporters/people/7?tab=notes" }),
}));
vi.mock("@/lib/accounts/staff-accounts.server", () => ({
  admins: async () => ["admin@pauseai.uk", "jane.smith@pauseai.uk"],
}));

describe("the signed-in pages' forbidden page", () => {
  it("names the part of the page asked for, by its address, and every admin", async () => {
    const page = await PageForbidden();
    expect(page.type).toBe(StaffForbidden);
    expect(page.props).toEqual({ part: "supporters/people", admins: ["admin@pauseai.uk", "jane.smith@pauseai.uk"] });
  });
});
