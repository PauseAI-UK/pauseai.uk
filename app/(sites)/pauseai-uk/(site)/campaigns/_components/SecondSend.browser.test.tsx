import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { copy } from "@/lib/content/pauseai-uk/email-your-mp";
import { secondSendWhen } from "@/lib/campaigns/second-send";
import { navigation } from "@/tests/browser/navigation";
import { exampleCampaigns } from "./campaigns.examples";
import { markSent, readSent, saveDraft } from "./draft.client";
import { exampleDraft } from "./draft.examples";
import AfterSending, { AfterSendingView } from "./AfterSending";
import LetterPreview from "./LetterPreview";
import LetterSent from "./LetterSent";
import PauseConLobby from "./PauseConLobby";

// A campaign's second send, as its writer sees it: the choice on Check your
// letter, then what the thank-you page says of it, which they can cancel and
// ask for again; and PauseCon's lobby day under the thanks.

const AT = "2099-01-05T08:00:00.000Z";
const { day, time } = secondSendWhen(AT);
const KEY = "00000000-0000-4000-8000-000000000000";
const pause = { ...exampleCampaigns[2], secondSendAt: AT };
const words = copy.sent.secondSend;

/** What each request asked, and how the server answers the next. */
let asked: { url: string; body: Record<string, unknown> }[];
let answer: (body: Record<string, unknown>) => Promise<Response>;

beforeEach(() => {
  asked = [];
  answer = async () => Response.json(null);
  vi.spyOn(window, "fetch").mockImplementation(async (url, init) => {
    const body = JSON.parse(String(init!.body)) as Record<string, unknown>;
    asked.push({ url: String(url), body });
    return answer(body);
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  sessionStorage.clear();
});

describe("Check your letter, for a campaign with a second send", () => {
  it("offers sending it again, picked to start with, and sends the choice with the key the server gives", async () => {
    answer = async () => Response.json({ ok: true, writerKey: KEY });
    saveDraft({ ...exampleDraft, campaign: pause.slug });
    await render(<LetterPreview campaign={pause} />);
    const twice = page.getByRole("radio", { name: copy.preview.secondSend.twice(day, time) });
    await expect.element(twice).toBeChecked();
    await expect.element(page.getByText(copy.preview.secondSend.why(day, time))).toBeVisible();
    await page.getByRole("button", { name: copy.preview.send }).click();
    await vi.waitFor(() => expect(navigation.pushed).toContain(`/campaigns/${pause.slug}/sent`));
    expect(asked[0].body.secondSend).toBe(true);
    expect(readSent(pause.slug)).toEqual({ campaign: pause.slug, mpName: exampleDraft.mp.name, writerKey: KEY });
  });

  it("sends it once when they choose Just now", async () => {
    answer = async () => Response.json({ ok: true });
    saveDraft({ ...exampleDraft, campaign: pause.slug });
    await render(<LetterPreview campaign={pause} />);
    await page.getByRole("radio", { name: copy.preview.secondSend.once }).click();
    await page.getByRole("radio", { name: copy.preview.secondSend.twice(day, time) }).click();
    await page.getByRole("radio", { name: copy.preview.secondSend.once }).click();
    await page.getByRole("button", { name: copy.preview.send }).click();
    await vi.waitFor(() => expect(asked).toHaveLength(1));
    expect(asked[0].body.secondSend).toBe(false);
  });

  it("offers nothing once the day it goes has come", async () => {
    saveDraft({ ...exampleDraft, campaign: pause.slug });
    await render(<LetterPreview campaign={{ ...pause, secondSendAt: "2020-01-05T08:00:00.000Z" }} />);
    await expect.element(page.getByRole("button", { name: copy.preview.send })).toBeVisible();
    await expect.element(page.getByRole("radio")).not.toBeInTheDocument();
  });
});

describe("the thank-you page's second send", () => {
  it("asks the server about the letter by its key, says when it goes, and cancels it and asks for it again", async () => {
    answer = async (body) =>
      Response.json(
        body.ask === "second-send"
          ? { state: body.wanted ? "wanted" : "cancelled" }
          : { secondSend: { state: "wanted", at: AT } },
      );
    markSent({ campaign: pause.slug, mpName: "Polly Placeholder", writerKey: KEY });
    await render(<LetterSent campaign={pause} />);
    await expect.element(page.getByText(words.scheduled(day, time))).toBeVisible();
    expect(asked[0]).toEqual({ url: "/api/email-your-mp/thank-you", body: { key: KEY, ask: "read" } });
    await page.getByRole("button", { name: words.cancel }).click();
    await expect.element(page.getByText(words.cancelled)).toBeVisible();
    expect(asked[1].body).toEqual({ key: KEY, ask: "second-send", wanted: false });
    await page.getByRole("button", { name: words.again(day, time) }).click();
    await expect.element(page.getByText(words.scheduled(day, time))).toBeVisible();
    expect(asked[2].body).toEqual({ key: KEY, ask: "second-send", wanted: true });
  });

  it("says nothing of one they declined, one gone, one it has nothing for, or when the server fails", async () => {
    for (const shown of [{ secondSend: { state: "declined", at: AT } }, { secondSend: null }, null]) {
      answer = async () => Response.json(shown);
      const { unmount } = await render(<AfterSending writerKey={KEY} />);
      await vi.waitFor(() => expect(asked.length).toBeGreaterThan(0));
      await expect.element(page.getByText(words.scheduled(day, time))).not.toBeInTheDocument();
      await expect.element(page.getByRole("button")).not.toBeInTheDocument();
      await unmount();
      asked = [];
    }
    answer = async () => new Response("down", { status: 500 });
    await render(<AfterSending writerKey={KEY} />);
    await vi.waitFor(() => expect(asked).toHaveLength(1));
    await expect.element(page.getByRole("button")).not.toBeInTheDocument();
  });

  it("says nothing of one declined on Check your letter", async () => {
    await render(
      <>
        <AfterSendingView writerKey={KEY} shown={{ secondSend: { state: "declined", at: AT } }} />
        <p>After</p>
      </>,
    );
    await expect.element(page.getByText("After")).toBeVisible();
    expect(document.body.textContent).not.toContain(words.scheduled(day, time));
  });

  it("says one that's going says when, with nothing to change", async () => {
    answer = async () => Response.json({ secondSend: { state: "sent", at: AT } });
    await render(<AfterSending writerKey={KEY} />);
    await expect.element(page.getByText(words.scheduled(day, time))).toBeVisible();
    await expect.element(page.getByRole("button")).not.toBeInTheDocument();
  });

  it("says when cancelling fails, or the server has no letter for the key, and leaves it as it was", async () => {
    answer = async (body) =>
      body.ask === "second-send"
        ? Response.json({ state: null })
        : Response.json({ secondSend: { state: "wanted", at: AT } });
    await render(<AfterSending writerKey={KEY} />);
    await page.getByRole("button", { name: words.cancel }).click();
    await expect.element(page.getByText(words.failed)).toBeVisible();
    answer = async () => new Response("down", { status: 500 });
    await page.getByRole("button", { name: words.cancel }).click();
    await expect.element(page.getByText(words.failed)).toBeVisible();
    await expect.element(page.getByText(words.scheduled(day, time))).toBeVisible();
  });
});

describe("PauseConLobby", () => {
  it("asks them to lobby their MP until the lobby day is over, then says nothing", async () => {
    const { unmount } = await render(<PauseConLobby at={new Date("2027-03-02T20:00:00Z")} />);
    await expect.element(page.getByRole("heading", { name: copy.sent.lobby.heading })).toBeVisible();
    await expect
      .element(page.getByRole("link", { name: copy.sent.lobby.signUp }))
      .toHaveAttribute("href", "/pausecon-uk-2027/sign-up");
    await unmount();
    await render(<PauseConLobby at={new Date("2027-03-03T00:00:00Z")} />);
    await expect.element(page.getByRole("heading", { name: copy.sent.lobby.heading })).not.toBeInTheDocument();
  });
});
