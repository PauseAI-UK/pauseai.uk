import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { copy } from "@/lib/content/pauseai-uk/email-your-mp";
import { exampleCampaigns } from "./campaigns.examples";
import { spamCheckCopy } from "@/lib/content/spam-check";
import { navigation } from "@/tests/browser/navigation";
import { readDraft, readSent, saveDraft } from "./draft.client";
import { exampleDraft, exampleMp } from "./draft.examples";
import LetterPreview from "./LetterPreview";
import type { TurnstileApi } from "@/components/ui/Turnstile";

const [letterToPm, bill] = exampleCampaigns;
const MP = exampleMp;
const DRAFT = exampleDraft;

type TestWindow = Window & { dataLayer?: unknown[]; turnstile?: TurnstileApi };
const w = window as TestWindow;

let sent: Record<string, unknown>[];
let respond: () => Promise<Response>;

beforeEach(() => {
  sent = [];
  respond = async () => Response.json({ ok: true });
  delete w.dataLayer;
  vi.spyOn(window, "fetch").mockImplementation(async (url, init) => {
    expect(url).toBe("/api/email-your-mp/letters");
    sent.push(JSON.parse(String(init!.body)));
    return respond();
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  sessionStorage.clear();
  delete w.turnstile;
});

const send = () => page.getByRole("button", { name: copy.preview.send });

describe("LetterPreview", () => {
  it("shows the letter exactly as it will be sent", async () => {
    saveDraft(DRAFT);
    const { container } = await render(<LetterPreview campaign={letterToPm} />);
    await expect.element(page.getByText(MP.name)).toBeVisible();
    await expect.element(page.getByText("My subject")).toBeVisible();
    expect(container.querySelector("article div")!.innerHTML).toBe("<p>My <strong>letter</strong></p>");
    for (const attachment of letterToPm.attachments) {
      await expect
        .element(page.getByRole("link", { name: new RegExp(attachment.title) }))
        .toHaveAttribute("href", `/pauseai-uk/pdfs/${attachment.file}`);
    }
    await expect.element(page.getByText(copy.preview.replyNotice)).toBeVisible();
    await expect
      .element(page.getByRole("link", { name: copy.preview.edit }))
      .toHaveAttribute("href", `/campaigns/${letterToPm.slug}/write`);
  });

  it("shows what was typed as text, not markup", async () => {
    saveDraft({
      ...DRAFT,
      address: "<img src=x onerror=alert(1)>",
      letter: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "<b>hi</b>" }] }] },
    });
    const { container } = await render(<LetterPreview campaign={letterToPm} />);
    await expect.element(page.getByText("<b>hi</b>")).toBeVisible();
    expect(container.querySelector("article b, article div img")).toBeNull();
  });

  it("leaves out attachments when there are none", async () => {
    saveDraft({ ...DRAFT, campaign: bill.slug });
    await render(<LetterPreview campaign={bill} />);
    await expect.element(send()).toBeVisible();
    await expect.element(page.getByRole("list", { name: copy.form.attachments })).not.toBeInTheDocument();
  });

  it("says there's nothing to preview without a draft, and links back to the form", async () => {
    await render(<LetterPreview campaign={letterToPm} />);
    await expect.element(page.getByText(copy.preview.none)).toBeVisible();
    await expect
      .element(page.getByRole("link", { name: copy.preview.backToForm }))
      .toHaveAttribute("href", `/campaigns/${letterToPm.slug}#email-your-mp`);
    await expect.element(send()).not.toBeInTheDocument();
  });

  it("sends the draft, counts the conversion once, and goes to the sent page", async () => {
    saveDraft({ ...DRAFT, nickname: "bot" });
    await render(<LetterPreview campaign={letterToPm} />);
    await page.getByLabelText(copy.preview.consent).click();
    await send().click();

    await vi.waitFor(() => expect(navigation.pushed).toEqual([`/campaigns/${letterToPm.slug}/sent`]));
    expect(sent).toEqual([
      {
        campaign: letterToPm.slug,
        name: "Jane Smith",
        postcode: "sw1a 1aa",
        address: "1 High St\nLondon",
        email: "jane@example.com",
        subject: "My subject",
        letter: DRAFT.letter,
        draftHash: "0badcafe",
        campaignLetterId: 1,
        consent: true,
        nickname: "bot",
        turnstileToken: "",
        secondSend: false,
      },
    ]);
    expect(w.dataLayer).toEqual([{ event: "mp_email_sent" }]);
    expect(readDraft(letterToPm.slug)).toBeNull();
    expect(readSent(letterToPm.slug)).toEqual({ campaign: letterToPm.slug, mpName: MP.name });
    // Still sending while the next page loads, so it can't be sent twice.
    await expect.element(send()).toBeDisabled();
    await expect.element(send()).toHaveAttribute("aria-busy", "true");
  });

  it("says on the sent page a letter that's queued will go soon, or once its MP's address works, or is being checked", async () => {
    respond = async () => Response.json({ ok: true, queued: "daily_limit" });
    saveDraft(DRAFT);
    await render(<LetterPreview campaign={letterToPm} />);
    await send().click();
    await vi.waitFor(() =>
      expect(readSent(letterToPm.slug)).toEqual({ campaign: letterToPm.slug, mpName: MP.name, queued: "soon" }),
    );
    // Each of the server's other answers for one kept and not gone, with what the sent page then says of it.
    for (const [queued, says] of [
      ["blocked", "blocked"],
      ["not_connected", "soon"],
      ["failed", "soon"],
      ["may-have-gone", "unconfirmed"],
    ]) {
      respond = async () => Response.json({ ok: true, queued });
      saveDraft(DRAFT);
      await render(<LetterPreview campaign={letterToPm} />);
      await page.getByRole("button", { name: copy.preview.send }).last().click();
      await vi.waitFor(() =>
        expect(readSent(letterToPm.slug)).toEqual({ campaign: letterToPm.slug, mpName: MP.name, queued: says }),
      );
    }
  });

  it("adds to an existing dataLayer", async () => {
    w.dataLayer = ["gtm"];
    saveDraft(DRAFT);
    await render(<LetterPreview campaign={letterToPm} />);
    await send().click();
    await vi.waitFor(() => expect(w.dataLayer).toEqual(["gtm", { event: "mp_email_sent" }]));
  });

  it("shows the server's refusal, counts nothing, keeps the draft, and lets the sender try again", async () => {
    respond = async () => Response.json({ ok: false, reason: "already-sent" });
    saveDraft(DRAFT);
    await render(<LetterPreview campaign={letterToPm} />);
    await send().click();
    await expect.element(page.getByRole("alert")).toHaveTextContent(copy.errors.alreadySent);
    expect(w.dataLayer).toBeUndefined();
    expect(navigation.pushed).toEqual([]);
    expect(readDraft(letterToPm.slug)).toEqual(DRAFT);

    respond = async () => {
      throw new TypeError("offline");
    };
    await send().click();
    await expect.element(page.getByRole("alert")).toHaveTextContent(copy.preview.networkError);
    expect(w.dataLayer).toBeUndefined();
  });

  it("is pending while it waits", async () => {
    let finish!: (res: Response) => void;
    respond = () => new Promise((resolve) => (finish = resolve));
    saveDraft(DRAFT);
    await render(<LetterPreview campaign={letterToPm} />);
    await send().click();
    await expect.element(send()).toHaveAttribute("aria-busy", "true");
    finish(Response.json({ ok: false, reason: "failed" }));
    await expect.element(send()).toBeEnabled();
  });

  it("waits for Turnstile's token, sends it, then gets a fresh one", async () => {
    const widgets: Record<string, (token: string) => void>[] = [];
    w.turnstile = {
      render: (_el, options) => {
        widgets.push(options as (typeof widgets)[number]);
        return `w${widgets.length}`;
      },
      remove: () => {},
    };
    respond = async () => Response.json({ ok: false, reason: "spam-failed" });
    saveDraft(DRAFT);
    await render(<LetterPreview campaign={letterToPm} turnstileSiteKey="site-key" />);

    await expect.element(send()).toBeDisabled();
    await vi.waitFor(() => expect(widgets).toHaveLength(1));
    widgets[0].callback("token-1");
    await send().click();
    await expect.element(page.getByRole("alert")).toHaveTextContent(spamCheckCopy.refused["spam-failed"]);
    expect(sent[0].turnstileToken).toBe("token-1");

    await vi.waitFor(() => expect(widgets).toHaveLength(2));
    await expect.element(send()).toBeDisabled();
  });
});
