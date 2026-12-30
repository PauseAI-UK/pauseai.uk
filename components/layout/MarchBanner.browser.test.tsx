import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToString } from "react-dom/server";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { marchBanner } from "@/lib/content/pauseai-uk/march";
import MarchBanner from "./MarchBanner";

const at = vi.hoisted(() => ({ path: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => at.path }));

afterEach(() => {
  vi.useRealTimers();
  at.path = "/";
});

const onDate = (now: string) => vi.useFakeTimers({ now: new Date(now), toFake: ["Date"] });

describe("MarchBanner", () => {
  it("links its name and Register to the march's sign-up, with the banner's tag", async () => {
    onDate("2027-01-15T09:00:00Z");
    await render(<MarchBanner {...marchBanner} />);
    await expect.element(page.getByText("Sat 13 Mar 2027 · London")).toBeVisible();
    for (const name of [/March to Freeze AI/, "Register →"]) {
      await expect
        .element(page.getByRole("link", { name }))
        .toHaveAttribute("href", "/demonstrations/march-to-freeze-ai-mar-27?utm_source=bn");
    }
  });

  it.each(["/contact-preferences/abc", "/donate"])("isn't on %s, but is on the page after it", async (quiet) => {
    onDate("2027-01-15T09:00:00Z");
    at.path = quiet;
    const { container, rerender } = await render(<MarchBanner {...marchBanner} />);
    expect(container.querySelector("aside")).toBeNull();
    at.path = "/events";
    await rerender(<MarchBanner {...marchBanner} />);
    expect(container.querySelector("aside")).not.toBeNull();
  });

  it("goes once the march is over", async () => {
    onDate("2027-03-13T14:59:00Z");
    const { container, rerender } = await render(<MarchBanner {...marchBanner} />);
    expect(container.querySelector("aside")).not.toBeNull();
    vi.setSystemTime(new Date("2027-03-13T15:00:00Z"));
    await rerender(<MarchBanner {...marchBanner} />);
    expect(container.querySelector("aside")).toBeNull();
  });

  it("is always in the server's HTML, so hydration matches whatever the date", () => {
    onDate("2028-01-01T00:00:00Z");
    expect(renderToString(<MarchBanner {...marchBanner} />)).toContain("Register");
  });
});
