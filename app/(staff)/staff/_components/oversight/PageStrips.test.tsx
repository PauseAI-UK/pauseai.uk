import { describe, expect, it, vi } from "vitest";
import NotificationStrips from "../email/NotificationStrips";
import { exampleStrips } from "../email/NotificationStrips.examples";
import PageStrips from "./PageStrips";

const { requireStaff, stripsOf, dismissNotificationNow } = vi.hoisted(() => ({
  requireStaff: vi.fn(),
  stripsOf: vi.fn(),
  dismissNotificationNow: vi.fn(),
}));
vi.mock("@/lib/accounts/auth.server", () => ({ requireStaff }));
vi.mock("@/lib/email/notify.server", () => ({ stripsOf }));
vi.mock("./actions", () => ({ dismissNotificationNow }));

describe("PageStrips", () => {
  it("shows the viewer the strips of what the page shows, with Dismiss and the page's own Watch", async () => {
    requireStaff.mockResolvedValue({ email: "jo@pauseai.uk" });
    stripsOf.mockResolvedValue(exampleStrips);
    const shown = { kinds: [], about: { conference: 1 } };
    const watch = { conference: vi.fn() };
    const strips = await PageStrips({ shown, watch });
    expect(stripsOf).toHaveBeenCalledWith(shown, "jo@pauseai.uk");
    expect(strips.type).toBe(NotificationStrips);
    expect(strips.props).toEqual({ strips: exampleStrips, dismiss: dismissNotificationNow, watch });
  });
});
