import { describe, expect, it, onTestFinished, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import CampaignView from "./CampaignView";
import { exampleCampaign, exampleVersions } from "./CampaignPages.examples";
import { emptyLettersSearch } from "../letters/LettersTable.examples";
import { SecondSendFormExample } from "./SecondSendForm.gallery.client";
import { mailingsCopy } from "../mailings/copy";
import { campaignsCopy } from "./copy";

const copy = campaignsCopy.secondSend;
/** Whether the page says `text`, whichever element it's in. */
const says = (text: string) => expect.poll(() => document.body.textContent).toContain(text);

describe("a campaign's second send on its staff page", () => {
  const view = (secondSend?: Parameters<typeof CampaignView>[0]["secondSend"]) => (
    <CampaignView
      organisation={PAUSEAI_UK_ORGANISATION}
      campaign={{ ...exampleCampaign, kind: "code" }}
      versions={exampleVersions}
      changed={0}
      letters={{ letters: [], total: 0, pages: 1, pageSize: 100 }}
      search={emptyLettersSearch}
      secondSend={secondSend}
    />
  );

  it("says it has none, with Set up; or when it goes, its line and its letters counted, with Change", async () => {
    const { rerender } = await render(view({ at: null, opening: null, counts: {} }));
    const box = page.getByRole("region", { name: copy.title });
    await says(copy.none);
    await expect
      .element(box.getByRole("link", { name: copy.set }))
      .toHaveAttribute("href", `/staff/supporters/campaigns/${exampleCampaign.slug}/second-send`);
    await rerender(
      view({ at: new Date("2027-01-05T08:03:00Z"), opening: "I wrote before.", counts: { wanted: 3, declined: 1 } }),
    );
    await says("I wrote before.");
    await says(`${copy.counts.wanted}3`);
    await says(`${copy.counts.declined}1`);
    expect(document.body.textContent).not.toContain(copy.counts.sent);
    await expect.element(box.getByRole("link", { name: copy.change })).toBeVisible();
    // A campaign whose letter staff don't write has no box.
    await rerender(view());
    await expect.element(box).not.toBeInTheDocument();
  });
});

describe("SecondSendForm", () => {
  it("starts a new one the morning after the first run it could go in, and saves the time picked and the line", async () => {
    vi.useFakeTimers({ now: new Date("2026-10-16T06:00:00Z"), toFake: ["Date"] });
    onTestFinished(() => void vi.useRealTimers());
    await render(<SecondSendFormExample at={null} opening={null} />);
    await expect.element(page.getByRole("button", { name: copy.remove })).not.toBeInTheDocument();
    await page.getByRole("combobox", { name: mailingsCopy.mailingPages.hour }).selectOptions("9");
    await page.getByLabelText(copy.opening).fill("I wrote before.");
    await page.getByRole("button", { name: copy.save }).click();
    await says('setSecondSendNow({"day":"2026-10-17","hour":"9","minute":"3","opening":"I wrote before."})');
  });

  it("starts from one already set, with Remove the second send", async () => {
    vi.useFakeTimers({ now: new Date("2026-10-16T06:00:00Z"), toFake: ["Date"] });
    onTestFinished(() => void vi.useRealTimers());
    await render(<SecondSendFormExample at={new Date("2027-01-05T08:03:00Z")} opening="I wrote before." />);
    // A label round a box with words in takes them into its name, so the box is found by its own name.
    await expect
      .poll(() => document.querySelector<HTMLTextAreaElement>("textarea[name=opening]")?.value)
      .toBe("I wrote before.");
    await page.getByRole("button", { name: copy.remove }).click();
    await says('"none":"true"');
  });
});
