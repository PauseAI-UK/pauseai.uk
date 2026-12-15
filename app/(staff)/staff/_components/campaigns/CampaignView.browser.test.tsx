import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { campaigns } from "@/lib/content/pauseai-uk/email-your-mp";
import type { CampaignSummary } from "@/lib/campaigns/campaigns.server";
import type { UnpublishedDraft } from "@/lib/campaigns/campaign-letters.server";
import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import CampaignView from "./CampaignView";
import {
  exampleChanged,
  exampleCampaign,
  exampleCampaignEmpty,
  exampleCampaignNoAsk,
  exampleVersions,
} from "./CampaignPages.examples";
import { emptyLettersSearch, exampleLetter } from "../letters/LettersTable.examples";
import { asksCopy } from "@/lib/asks/copy";
import { mailingsCopy } from "../mailings/copy";
import { campaignsCopy } from "./copy";
import { lettersCopy } from "../letters/copy";

const copy = campaignsCopy.campaigns;
const NOW = "2026-11-05T09:00:00Z";
const link = (name: string) => page.getByRole("link", { name, exact: true });
/** Whether the page says `text`, whichever element it's in and however its line wraps. */
const says = (text: string) => expect.poll(() => document.body.textContent).toContain(text);

describe("CampaignView's public page", () => {
  const view = (campaign: CampaignSummary) => (
    <CampaignView
      organisation={PAUSEAI_UK_ORGANISATION}
      campaign={campaign}
      versions={exampleVersions}
      changed={0}
      letters={{ letters: [], total: 0, pages: 1, pageSize: 100 }}
      search={emptyLettersSearch}
    />
  );

  it("leads to the campaign on the site, else where its letter is kept, else says there's none", async () => {
    const see = () => page.getByRole("link", { name: campaignsCopy.campaigns.seePublicPage });
    const code = campaigns[0];
    const { rerender } = await render(view({ ...exampleCampaign, slug: code.slug, kind: "code" }));
    await expect.element(see()).toHaveAttribute("href", `/campaigns/${code.slug}`);
    await expect.element(page.getByRole("link", { name: asksCopy.asks.edit, exact: true })).not.toBeInTheDocument();
    // One staff made has its page on the site too, and can be edited.
    await rerender(view({ ...exampleCampaign, slug: "stop-the-race", kind: "staff", createdBy: "jo@pauseai.uk" }));
    await expect.element(see()).toHaveAttribute("href", "/campaigns/stop-the-race");
    // Quiet words at the top right.
    await expect
      .element(page.getByRole("link", { name: asksCopy.asks.edit, exact: true }))
      .toHaveAttribute("href", "/staff/supporters/campaigns/stop-the-race/edit");
    await rerender(view({ ...exampleCampaign, slug: "gone", url: "https://example.org/letter.pdf" }));
    await expect.element(see()).toHaveAttribute("href", "https://example.org/letter.pdf");
    await rerender(view({ ...exampleCampaign, slug: "gone", url: null }));
    expect(see().query()).toBeNull();
  });
});

describe("CampaignView's letter", () => {
  const discard = vi.fn(async () => ({ ok: true as const }));
  const DRAFT: UnpublishedDraft = { id: 9, updatedAt: new Date("2026-11-27T10:00:00Z"), updatedBy: "jo@pauseai.uk" };
  const view = (draft?: UnpublishedDraft | null) => (
    <CampaignView
      organisation={PAUSEAI_UK_ORGANISATION}
      campaign={{ ...exampleCampaign, slug: campaigns[0].slug }}
      versions={exampleVersions}
      changed={0}
      draft={draft}
      discard={discard}
      letters={{ letters: [], total: 0, pages: 1, pageSize: 100 }}
      search={emptyLettersSearch}
    />
  );

  it("leads to editing a campaign's letter, or to its unpublished draft, with Delete draft beside it and who saved it under the letter; for one not in the code, nowhere", async () => {
    const edit = (name: string) => page.getByRole("link", { name });
    const remove = () => page.getByRole("button", { name: mailingsCopy.mailingPages.deleteDraft });
    const { rerender } = await render(view(null));
    await expect
      .element(edit(copy.editLetter))
      .toHaveAttribute("href", `/staff/supporters/campaigns/${campaigns[0].slug}/letter`);
    expect(remove().query()).toBeNull();
    await rerender(view(DRAFT));
    await expect
      .element(edit(copy.carryOn))
      .toHaveAttribute("href", `/staff/supporters/campaigns/${campaigns[0].slug}/letter`);
    await expect.element(remove()).toBeVisible();
    await says(copy.unpublished("27 Nov 2026", "jo@pauseai.uk"));
    await rerender(view({ ...DRAFT, updatedBy: null }));
    await says(copy.unpublished("27 Nov 2026", null));
    await rerender(view());
    expect(edit(copy.editLetter).query()).toBeNull();
    expect(edit(copy.carryOn).query()).toBeNull();
  });
});

describe("CampaignView", () => {
  const letters = [
    exampleLetter,
    { ...exampleLetter, id: 2, status: "sent", answer: "signed" as const, constituency: null, party: "" },
    { ...exampleLetter, id: 3, status: "sent", repliedAt: new Date(NOW), ownWords: null, supporterId: null },
    { ...exampleLetter, id: 4, status: "sent", autoRepliedAt: new Date(NOW) },
    { ...exampleLetter, id: 5, status: "not_sent", backend: "postmark" as const },
    { ...exampleLetter, id: 6, status: "not_sent", backend: "airtable" as const },
  ];
  const view = (campaign = exampleCampaign, search = emptyLettersSearch) => (
    <CampaignView
      organisation={PAUSEAI_UK_ORGANISATION}
      campaign={campaign}
      versions={exampleVersions}
      changed={exampleChanged}
      letters={{ letters, total: 150, pages: 2, pageSize: 100 }}
      search={search}
    />
  );

  it("says who it's from and to, its ask and how many answered, with its letters", async () => {
    await render(view());
    await expect.element(page.getByRole("heading", { level: 1 })).toHaveTextContent(exampleCampaign.title);
    await says(copy.supporters(10));
    await says(staffVocabulary.politicians(9));
    await says(mailingsCopy.mailingPages.answeredBar(3, 9));
    await expect
      .element(link(exampleCampaign.askTitle!))
      .toHaveAttribute("href", `/staff/politicians/asks/${exampleCampaign.ask}`);
    await says(asksCopy.statuses.signed);
    // Each letter's one tag: answered in place of sent; what refused one, where that's known.
    const tags = lettersCopy.copyStates.tags;
    await says(tags["unreached:bounced"]!);
    await says(tags.answered!);
    await says(tags.replied!);
    await says(tags["error:postmark"]!);
    await expect.element(page.getByText(tags.error!, { exact: true })).toBeVisible();
    // One only an automatic reply came back to, which is no reply.
    await says(tags["sent:auto-reply"]!);
    // The counts in two groups, each under its total.
    await expect.element(page.getByRole("group", { name: `11 ${lettersCopy.copyStates.groups.went}` })).toBeVisible();
    await expect
      .element(page.getByRole("link", { name: `1 ${lettersCopy.copyStates.counts.unreached}` }))
      .toHaveAttribute("href", `/staff/supporters/campaigns/${exampleCampaign.slug}?tab=unreached`);
    await expect
      .element(page.getByRole("link", { name: copy.changedLink(exampleChanged) }))
      .toHaveAttribute("href", `/staff/supporters/campaigns/${exampleCampaign.slug}?tab=changed`);
    await expect
      .element(page.getByRole("link", { name: staffVocabulary.paging.next }))
      .toHaveAttribute("href", `/staff/supporters/campaigns/${exampleCampaign.slug}?page=2`);
  });

  it("with no ask, says so, with no bar and no answers", async () => {
    const { unmount } = await render(view(exampleCampaignNoAsk));
    expect(document.body.textContent).toContain(asksCopy.asks.noAsk);
    expect(document.querySelector("progress")).toBeNull();
    await expect.element(page.getByText(lettersCopy.copyStates.counts.answered!)).not.toBeInTheDocument();
    await unmount();
    // A count chosen heads the letters, and pressed again shows them all; so does the changed wording.
    const { unmount: again } = await render(
      view(exampleCampaignNoAsk, { ...emptyLettersSearch, tab: "replied", page: "2" }),
    );
    await expect.element(page.getByRole("heading", { name: lettersCopy.copyStates.tabs.replied })).toBeVisible();
    await expect
      .element(page.getByRole("link", { name: `2 ${lettersCopy.copyStates.counts.replied}` }))
      .toHaveAttribute("href", "/staff/supporters/campaigns/pauseai-info-liability");
    await expect.element(page.getByRole("link", { name: staffVocabulary.paging.previous })).toBeVisible();
    await again();
    await render(view(exampleCampaignEmpty, { ...emptyLettersSearch, tab: "changed" }));
    await expect.element(page.getByRole("heading", { name: copy.tabs.changed })).toBeVisible();
  });
});
