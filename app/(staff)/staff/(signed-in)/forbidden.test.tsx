import { describe, expect, it, vi } from "vitest";
import StaffForbidden from "../_components/shell/StaffForbidden";
import PageForbidden from "./forbidden";

vi.mock("@/lib/accounts/staff-accounts.server", () => ({
  admins: async () => ["admin@pauseai.uk", "jane.smith@pauseai.uk"],
}));

describe("the signed-in pages' forbidden page", () => {
  it("lists every admin", async () => {
    const page = await PageForbidden();
    expect(page.type).toBe(StaffForbidden);
    expect(page.props).toEqual({ admins: ["admin@pauseai.uk", "jane.smith@pauseai.uk"] });
  });
});
