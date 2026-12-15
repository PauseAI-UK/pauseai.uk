import { afterEach, describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { copy } from "@/lib/content/pauseai-uk/email-your-mp";
import { exampleCampaigns } from "./campaigns.examples";
import { markSent } from "./draft.client";
import LetterSent from "./LetterSent";
import LetterStep from "./LetterStep";

const [letterToPm, bill] = exampleCampaigns;

afterEach(() => sessionStorage.clear());

describe("LetterSent", () => {
  it("thanks the sender for the letter just sent, naming the MP, under the page's heading", async () => {
    markSent({ campaign: letterToPm.slug, mpName: "Polly Placeholder" });
    await render(
      <LetterStep title={copy.sent.title}>
        <LetterSent campaign={letterToPm} />
      </LetterStep>,
    );
    await expect.element(page.getByRole("heading", { level: 1 })).toHaveTextContent(copy.sent.title);
    await expect.element(page.getByRole("status")).toHaveTextContent(copy.sent.body("Polly Placeholder"));
    await expect.element(page.getByText(copy.sent.more)).toBeVisible();
  });

  it("says a queued letter will go soon, or once the MP's address works", async () => {
    markSent({ campaign: letterToPm.slug, mpName: "Polly Placeholder", queued: "soon" });
    const { unmount } = await render(<LetterSent campaign={letterToPm} />);
    await expect.element(page.getByRole("status")).toHaveTextContent(copy.sent.queued("Polly Placeholder"));
    await unmount();
    markSent({ campaign: letterToPm.slug, mpName: "Polly Placeholder", queued: "blocked" });
    await render(<LetterSent campaign={letterToPm} />);
    await expect.element(page.getByRole("status")).toHaveTextContent(copy.sent.waiting("Polly Placeholder"));
  });

  it("says a letter whose send broke off is with us and being checked, not that it's on its way", async () => {
    markSent({ campaign: letterToPm.slug, mpName: "Polly Placeholder", queued: "unconfirmed" });
    await render(<LetterSent campaign={letterToPm} />);
    await expect
      .element(page.getByRole("status"))
      .toHaveTextContent(
        "We have your letter to Polly Placeholder, but couldn't confirm it was delivered. One of our team will check and make sure it reaches them. You don't need to do anything.",
      );
    await expect.element(page.getByText(copy.sent.more)).toBeVisible();
  });

  it("says nothing's been sent for another campaign, or none at all, and links to the form", async () => {
    markSent({ campaign: letterToPm.slug, mpName: "Polly Placeholder" });
    await render(<LetterSent campaign={bill} />);
    await expect.element(page.getByText(copy.sent.none)).toBeVisible();
    await expect.element(page.getByRole("status")).not.toBeInTheDocument();
    await expect.element(page.getByText(copy.sent.more)).not.toBeInTheDocument();
    await expect
      .element(page.getByRole("link", { name: copy.preview.backToForm }))
      .toHaveAttribute("href", `/campaigns/${bill.slug}#email-your-mp`);
  });
});
