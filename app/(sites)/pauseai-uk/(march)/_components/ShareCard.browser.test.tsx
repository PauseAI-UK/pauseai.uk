import { marchSaid } from "@/lib/marches";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToString } from "react-dom/server";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { march } from "@/lib/content/pauseai-uk/march";
import { AI_IMPACTS_SURVEY_URL, marchSignupCopy } from "@/lib/content/pauseai-uk/march-signup";
import MarchSignupFrame from "../../../_components/MarchSignupFrame";
import ShareCard, { appRowFade } from "./ShareCard";

const copy = marchSignupCopy.share;

/** matchMedia, with the given query matching and the rest as they are. */
function mediaMatching(match: string) {
  const real = window.matchMedia.bind(window);
  vi.spyOn(window, "matchMedia").mockImplementation((query) =>
    query === match
      ? ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} } as unknown as MediaQueryList)
      : real(query),
  );
}

type GtagWindow = Window & { gtag?: (...args: unknown[]) => void };

let gtagCalls: unknown[][] = [];

/** The events the card has sent to GA through gtag, each as track() was given it. */
const pushed = () => gtagCalls.map(([, event, params]) => ({ event, ...(params as object) }));

beforeEach(() => {
  gtagCalls = [];
  (window as GtagWindow).gtag = (...args) => gtagCalls.push(args);
});

const shareEvent = (share_method: string) => ({ event: "march_share", share_method });

async function renderCard(onRegisterAnother = () => {}) {
  return render(
    <MarchSignupFrame>
      <ShareCard
        march={marchSaid(march)}
        email="testy@example.org"
        onRegisterAnother={onRegisterAnother}
        motion="still"
        onLeft={() => {}}
      />
    </MarchSignupFrame>,
  );
}

afterEach(() => {
  vi.restoreAllMocks();
  delete (window as GtagWindow).gtag;
});

describe("appRowFade", () => {
  it("fades whichever ends have more icons past them", () => {
    expect(appRowFade({ scrollLeft: 0, clientWidth: 100, scrollWidth: 100 })).toBe("none");
    expect(appRowFade({ scrollLeft: 0, clientWidth: 100, scrollWidth: 300 })).toBe("end");
    expect(appRowFade({ scrollLeft: 100, clientWidth: 100, scrollWidth: 300 })).toBe("both");
    expect(appRowFade({ scrollLeft: 200, clientWidth: 100, scrollWidth: 300 })).toBe("start");
  });
});

describe("ShareCard", () => {
  it("says first that they're registered, with the address they gave, and takes the focus there", async () => {
    await renderCard();
    await expect.element(page.getByText(copy.registered)).toBeVisible();
    // When and where, and the address they gave.
    await expect.element(page.getByText(copy.inTouch("testy@example.org"), { exact: false })).toBeVisible();
    await expect.element(page.getByText(copy.seeYou(march))).toBeVisible();
    expect(page.getByText(copy.seeYou(march)).element().tagName).toBe("STRONG");
    expect(copy.seeYou(march)).toContain(march.dateLong);
    const first = page.getByText(copy.registered).element().closest("[data-focus-first]")!;
    expect(first.compareDocumentPosition(page.getByRole("heading").element())).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("says when and where the march is as it's given, in its note and in what it shares by email and on Reddit", async () => {
    const moved = { ...marchSaid(march), dateLong: "Saturday 10th April, 2027" };
    await render(
      <ShareCard
        march={moved}
        email="testy@example.org"
        onRegisterAnother={() => {}}
        motion="still"
        onLeft={() => {}}
      />,
    );
    await expect.element(page.getByText("See you on Saturday 10th April, 2027 in London!")).toBeVisible();
    const subject = encodeURIComponent(
      "The biggest ever demonstration for AI safety - London, Saturday 10th April, 2027",
    );
    expect(page.getByRole("link", { name: "Email" }).element().getAttribute("href")).toContain(`subject=${subject}`);
    expect(page.getByRole("link", { name: "Reddit" }).element().getAttribute("href")).toContain(`title=${subject}`);
  });
  it("says why to share, linking the 18% to the survey, in bold", async () => {
    await renderCard();
    await expect.element(page.getByRole("heading", { name: "Double your impact" })).toBeVisible();
    const link = page.getByRole("link", { name: "18% chance" });
    await expect.element(link).toHaveAttribute("href", AI_IMPACTS_SURVEY_URL);
    expect(link.element().querySelector("strong")).not.toBeNull();
    await expect.element(page.getByText("as many people and groups as you can think of")).toBeVisible();
    expect(page.getByText("as many people and groups as you can think of").element().tagName).toBe("STRONG");
  });

  it("links to each place to post the message, with the link to the sign-up in it", async () => {
    await renderCard();
    await expect
      .element(page.getByRole("link", { name: "WhatsApp" }))
      .toHaveAttribute("href", `https://wa.me/?text=${encodeURIComponent(copy.message)}`);
    expect(copy.message).toContain("https://pauseai.uk/march?utm_source=sh");
    await expect
      .element(page.getByRole("link", { name: "Facebook" }))
      .toHaveAttribute(
        "href",
        `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent("https://pauseai.uk/march?utm_source=sh")}`,
      );
    expect(page.getByRole("list").getByRole("link").all()).toHaveLength(9);
  });

  it("tags every app's link the same, as a share, with one tag", async () => {
    await renderCard();
    for (const link of page.getByRole("list").getByRole("link").all()) {
      const href = decodeURIComponent(link.element().getAttribute("href")!);
      expect(href.match(/https:\/\/pauseai\.uk\/march\S*/)![0]).toMatch(
        /^https:\/\/pauseai\.uk\/march\?utm_source=sh(&|$)/,
      );
    }
  });

  it("tells Google Analytics which app the message went to", async () => {
    await renderCard();
    const whatsapp = page.getByRole("link", { name: "WhatsApp" }).element();
    // Pressed, but not followed: the test stays on its page.
    whatsapp.addEventListener("click", (e) => e.preventDefault());
    (whatsapp as HTMLElement).click();
    expect(pushed()).toEqual([shareEvent("whatsapp")]);
  });

  it("sends X, Bluesky and Threads the short message, inside their limits, and the rest the whole one", async () => {
    await renderCard();
    const text = (name: string, param: string) =>
      new URL(page.getByRole("link", { name, exact: true }).element().getAttribute("href")!).searchParams.get(param);
    expect(text("X", "text")).toBe(copy.shortMessage);
    expect(text("Bluesky", "text")).toBe(copy.shortMessage);
    expect(text("Threads", "text")).toBe(copy.shortMessage);
    expect(text("WhatsApp", "text")).toBe(copy.message);
    expect(text("Telegram", "url")).toBe(copy.message);
    expect(text("Email", "body")).toBe(copy.message);
    expect(copy.message.endsWith(copy.shortMessage)).toBe(true);
    // X counts a link as 23 characters, whatever its length, to 280;
    // Bluesky counts every character, to 300.
    expect([...copy.shortMessage.replace(copy.url, "x".repeat(23))].length).toBeLessThanOrEqual(280);
    expect([...copy.shortMessage].length).toBeLessThanOrEqual(300);
  });

  it("has the share button at the foot of the card, under the places to post", async () => {
    await renderCard();
    const apps = page.getByRole("list").element().getBoundingClientRect();
    const button = page.getByRole("button", { name: copy.copy }).element().getBoundingClientRect();
    expect(button.top).toBeGreaterThan(apps.bottom);
  });

  it("shows every app where there's a mouse, wrapped onto more lines on a narrow screen", async () => {
    await page.viewport(400, 800);
    await renderCard();
    const row = page.getByRole("list").element() as HTMLElement;
    const box = row.getBoundingClientRect();
    const apps = page.getByRole("list").getByRole("link").elements();
    expect(apps).toHaveLength(9);
    for (const app of apps) expect(app.getBoundingClientRect().right).toBeLessThanOrEqual(box.right);
    expect(new Set(apps.map((app) => app.getBoundingClientRect().top)).size).toBeGreaterThan(1);
    await expect.poll(() => row.dataset.fade).toBe("none");
    await page.viewport(1280, 900);
  });

  it("fades the app row's end on a narrow touch screen, and its start once scrolled", async () => {
    await page.viewport(400, 800);
    await renderCard();
    const row = page.getByRole("list").element() as HTMLElement;
    // The test browser has a mouse, so the row is set as a touch screen has it: one line, swiped.
    row.style.flexWrap = "nowrap";
    row.style.overflowX = "auto";
    await expect.poll(() => row.dataset.fade).toBe("end");
    row.scrollLeft = 60;
    await expect.poll(() => row.dataset.fade).toBe("both");
    row.scrollLeft = row.scrollWidth;
    await expect.poll(() => row.dataset.fade).toBe("start");
    await page.viewport(1280, 900);
  });

  it("copies the message and says so for a moment", async () => {
    const writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    await renderCard();
    await page.getByRole("button", { name: copy.copy }).click();
    expect(writeText).toHaveBeenCalledWith(copy.message);
    expect(copy.message).toContain("https://pauseai.uk/march?utm_source=sh");
    await expect.poll(pushed).toEqual([shareEvent("copy")]);
    await expect.element(page.getByRole("button", { name: copy.copied })).toBeVisible();
    await expect.element(page.getByRole("button", { name: copy.copy }), { timeout: 4000 }).toBeVisible();
  });

  it("doesn't say it copied when it couldn't", async () => {
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("denied"));
    await renderCard();
    await page.getByRole("button", { name: copy.copy }).click();
    await expect.element(page.getByRole("button", { name: copy.copy })).toBeVisible();
    expect(pushed()).toEqual([]);
  });

  it("offers the share sheet on a touch screen, with copying beside it", async () => {
    mediaMatching("(pointer: coarse)");
    const share = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("cancelled"));
    Object.defineProperty(navigator, "share", { value: share, configurable: true });
    try {
      await renderCard();
      await page.getByRole("button", { name: copy.share, exact: true }).click();
      expect(share).toHaveBeenCalledWith({ title: copy.emailSubject(march), text: copy.message });
      await expect.poll(pushed).toEqual([shareEvent("share_sheet")]);
      // Closing the sheet shares nothing, so tells GA nothing.
      await page.getByRole("button", { name: copy.share, exact: true }).click();
      await expect.poll(() => share.mock.calls.length).toBe(2);
      expect(pushed()).toHaveLength(1);
      // Copying, beside it, copies too.
      const writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
      await page.getByRole("button", { name: copy.copy }).click();
      expect(writeText).toHaveBeenCalledWith(copy.message);
      await expect.poll(pushed).toEqual([shareEvent("share_sheet"), shareEvent("copy")]);
    } finally {
      delete (navigator as { share?: unknown }).share;
    }
  });

  it("renders on the server with no share sheet", () => {
    const html = renderToString(
      <ShareCard
        march={marchSaid(march)}
        email="testy@example.org"
        onRegisterAnother={() => {}}
        motion="still"
        onLeft={() => {}}
      />,
    );
    expect(html).toContain(copy.copy);
    expect(html).not.toContain(`${copy.share}<`);
  });

  it("starts again for someone else", async () => {
    const onRegisterAnother = vi.fn();
    await renderCard(onRegisterAnother);
    await page.getByRole("button", { name: copy.registerAnother }).click();
    expect(onRegisterAnother).toHaveBeenCalledOnce();
  });
});
