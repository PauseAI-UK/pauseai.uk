import { staffHref } from "@/lib/staff-links";
import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { asksCopy } from "@/lib/asks/copy";
import { staffTime } from "@/lib/staff-time";
import { exampleAsks } from "../asks/AsksList.examples";
import { exampleProxiedLetterDetails } from "../letters/LettersTable.examples";
import { mailingsCopy } from "../mailings/copy";
import type { SetStatus } from "../politicians/AskRow";
import { politiciansCopy } from "../politicians/copy";
import { examplePolitician } from "../politicians/PoliticianTable.examples";
import CampaignReplyThread from "./CampaignReplyThread";
import { exampleCampaignAsk, exampleDealtLetter } from "./CampaignReplyThread.gallery.client";

const words = politiciansCopy.politician;
const answers = mailingsCopy.answers;
const politician = { ...examplePolitician, statuses: {} };

// The page's address, which the place a page says things at its top reads; and a router, for the thread's links.
vi.mock("next/navigation", () => ({
  usePathname: () => staffHref.supporterLetter(1),
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({}),
}));

describe("CampaignReplyThread", () => {
  it("puts Set answer and Nothing to do under the reply waiting, sending its ID and the MP's answer", async () => {
    const setStatus = vi.fn<SetStatus>(async () => ({ ok: true }));
    const deal = vi.fn<(form: FormData) => Promise<{ ok: true }>>(async () => ({ ok: true }));
    await render(
      <CampaignReplyThread
        letter={exampleProxiedLetterDetails}
        waiting={1}
        politician={politician}
        ask={exampleCampaignAsk}
        setStatus={setStatus}
        deal={deal}
      />,
    );
    // Under the MP's reply, and no other.
    const reply = page.getByRole("article", { name: exampleProxiedLetterDetails.messages[0]!.subject }).first();
    await reply.getByRole("button", { name: answers.nothing }).click();
    await expect.poll(() => deal.mock.calls.length).toBe(1);
    expect(Object.fromEntries(deal.mock.calls[0]![0])).toEqual({ replyId: "1" });
    expect(page.getByRole("button", { name: answers.nothing }).elements()).toHaveLength(1);
    await reply.getByRole("button", { name: words.setAnswer }).click();
    await page.getByRole("radio", { name: asksCopy.statuses.other }).click();
    await page.getByLabelText(words.note).fill("A party template");
    // Pressed where it is, as the bubble hangs below the test's short frame.
    (page.getByRole("button", { name: words.save }).element() as HTMLButtonElement).click();
    await expect.poll(() => setStatus.mock.calls.length).toBe(1);
    expect(Object.fromEntries(setStatus.mock.calls[0]![0])).toEqual({
      politicianId: String(politician.id),
      ask: "frontier-ai-letter",
      status: "other",
      note: "A party template",
    });
  });

  it("offers only Nothing to do with no ask, or one an import fills; with none waiting, says who dealt with it", async () => {
    const props = {
      politician,
      setStatus: async () => ({ ok: true as const }),
      deal: async () => ({ ok: true as const }),
    };
    const { rerender } = await render(
      <CampaignReplyThread {...props} letter={exampleProxiedLetterDetails} waiting={1} ask={undefined} />,
    );
    await expect.element(page.getByRole("button", { name: answers.nothing })).toBeVisible();
    expect(page.getByRole("button", { name: words.setAnswer }).elements()).toHaveLength(0);
    const imported = exampleAsks.find((ask) => ask.slug === "controlai-letter");
    await rerender(<CampaignReplyThread {...props} letter={exampleProxiedLetterDetails} waiting={1} ask={imported} />);
    expect(page.getByRole("button", { name: words.setAnswer }).elements()).toHaveLength(0);
    await rerender(
      <CampaignReplyThread {...props} letter={exampleDealtLetter} waiting={null} ask={exampleCampaignAsk} />,
    );
    await expect
      .element(
        page.getByText(
          answers.nothingDone("sam@pauseai.uk", staffTime(new Date("2026-10-13T11:00:00Z"), PAUSEAI_UK_ORGANISATION)),
        ),
      )
      .toBeVisible();
    expect(page.getByRole("button", { name: answers.nothing }).elements()).toHaveLength(0);
  });
});
