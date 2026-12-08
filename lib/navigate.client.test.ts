import { afterEach, describe, expect, it, vi } from "vitest";
import { navigate, openInNewWindow } from "./navigate.client";

afterEach(() => vi.unstubAllGlobals());

describe("navigate", () => {
  it("loads the URL as a new page", () => {
    const location = { href: "https://pauseai.uk/donate" };
    vi.stubGlobal("window", { location });
    navigate("https://donate.stripe.com/x");
    expect(location.href).toBe("https://donate.stripe.com/x");
  });
});

describe("openInNewWindow", () => {
  it("opens the URL in a new window that can't reach back to this page", () => {
    const open = vi.fn();
    vi.stubGlobal("window", { open });
    openInNewWindow("https://donate.stripe.com/x");
    expect(open).toHaveBeenCalledWith("https://donate.stripe.com/x", "_blank", "noopener");
  });
});
