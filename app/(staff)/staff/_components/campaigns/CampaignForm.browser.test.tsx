import { staffHref } from "@/lib/staff-links";
import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import type { FormResult } from "@/lib/form-result";
import CampaignForm, { type CampaignSaveRefusal } from "./CampaignForm";
import { exampleNewCampaign, exampleWrittenCampaign } from "./CampaignForm.examples";
import { exampleAsks } from "./CampaignLetterWriter.examples";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import { mailingsCopy } from "../mailings/copy";
import { campaignsCopy } from "./copy";

const copy = campaignsCopy.campaignForm;
type Save = (form: FormData) => Promise<FormResult<CampaignSaveRefusal>>;
type Remove = (form: FormData) => Promise<FormResult<"in-use" | "gone">>;

async function renderForm(
  campaign: Parameters<typeof CampaignForm>[0]["campaign"],
  save = vi.fn<Save>(async () => ({ ok: true })),
  remove = vi.fn<Remove>(async () => ({ ok: true })),
) {
  const rendered = await render(<CampaignForm campaign={campaign} asks={exampleAsks} save={save} remove={remove} />);
  return { save, remove, unmount: rendered.unmount };
}

const ask = () => page.getByLabelText(copy.ask);

describe("CampaignForm", () => {
  it("sends a new campaign's title, slug and ask, with nothing to delete", async () => {
    const { save } = await renderForm(null);
    await userEvent.fill(page.getByLabelText(copy.title), "Stop the race");
    await userEvent.selectOptions(ask(), exampleAsks[0].slug);
    await page.getByRole("button", { name: copy.save }).click();
    await vi.waitFor(() => expect(save).toHaveBeenCalled());
    expect(Object.fromEntries(save.mock.calls[0][0])).toEqual({
      title: "Stop the race",
      slug: "stop-race",
      ask: exampleAsks[0].slug,
    });
    await expect.element(page.getByRole("button", { name: copy.delete })).not.toBeInTheDocument();
    await expect.element(page.getByText(copy.notDeletable)).not.toBeInTheDocument();
  });

  it("leads to a new ask's form, which comes back to this one", async () => {
    const newAsk = () => page.getByRole("link", { name: mailingsCopy.mailingPages.newAsk });
    const { unmount } = await renderForm(null);
    await expect
      .element(newAsk())
      .toHaveAttribute("href", `${staffHref.newAsk}?back=%2Fstaff%2Fsupporters%2Fcampaigns%2Fnew`);
    await unmount();
    await renderForm(exampleNewCampaign);
    await expect
      .element(newAsk())
      .toHaveAttribute(
        "href",
        `${staffHref.newAsk}?back=%2Fstaff%2Fsupporters%2Fcampaigns%2F${exampleNewCampaign.slug}%2Fedit`,
      );
  });

  it("suggests a new one's slug from its title, until staff type their own; an old one's is shown, and stays", async () => {
    const slug = () => page.getByRole("textbox", { name: staffVocabulary.publicUrl });
    const { unmount } = await renderForm(null);
    await expect.element(page.getByText(staffVocabulary.identifier)).not.toBeInTheDocument();
    await userEvent.fill(page.getByLabelText(copy.title), "Legislate for liability for AI model severe harm");
    await expect.element(slug()).toHaveValue("legislate-liability-ai-model-severe-harm");
    await userEvent.fill(slug(), "liability");
    await userEvent.fill(page.getByLabelText(copy.title), "Something else");
    await expect.element(slug()).toHaveValue("liability");
    // Emptied, it stays empty to type into, and the next change to the title fills it again.
    await userEvent.clear(slug());
    await expect.element(slug()).toHaveValue("");
    await userEvent.fill(page.getByLabelText(copy.title), "Stop the race");
    await expect.element(slug()).toHaveValue("stop-race");
    await unmount();
    await renderForm(exampleNewCampaign);
    await expect.element(slug()).not.toBeInTheDocument();
    await expect.element(page.getByRole("code")).toHaveTextContent(exampleNewCampaign.slug);
  });

  it("marks the slug wrong when it can't be one or is taken", async () => {
    await renderForm(
      null,
      vi.fn<Save>(async () => ({ ok: false, reason: "slug-taken" })),
    );
    await page.getByRole("button", { name: copy.save }).click();
    await expect.element(page.getByText(copy.refusals["slug-taken"])).toBeVisible();
    await expect
      .element(page.getByRole("textbox", { name: staffVocabulary.publicUrl }))
      .toHaveAttribute("aria-invalid", "true");
  });

  it("says why it wasn't saved, and marks the title wrong", async () => {
    await renderForm(
      null,
      vi.fn<Save>(async () => ({ ok: false, reason: "no-title" })),
    );
    await page.getByRole("button", { name: copy.save }).click();
    await expect.element(page.getByText(copy.refusals["no-title"])).toBeVisible();
    await expect.element(page.getByLabelText(copy.title)).toHaveAttribute("aria-invalid", "true");
  });

  it("edits one with no letters, sending its slug, and deletes it pressed twice", async () => {
    const { save, remove } = await renderForm(exampleNewCampaign);
    await expect.element(page.getByLabelText(copy.title)).toHaveValue(exampleNewCampaign.title);
    await expect.element(ask()).toBeEnabled();
    await page.getByRole("button", { name: copy.save }).click();
    await vi.waitFor(() => expect(save).toHaveBeenCalled());
    expect(Object.fromEntries(save.mock.calls[0][0])).toEqual({
      slug: exampleNewCampaign.slug,
      title: exampleNewCampaign.title,
      ask: "",
    });
    await page.getByRole("button", { name: copy.delete }).click();
    await page.getByRole("button", { name: staffVocabulary.deleteIt }).click();
    await vi.waitFor(() => expect(remove).toHaveBeenCalled());
    expect(remove.mock.calls[0][0].get("slug")).toBe(exampleNewCampaign.slug);
  });

  it("keeps the ask of one with letters, sending it as it is, and says why it can't be deleted", async () => {
    const { save } = await renderForm(exampleWrittenCampaign);
    await expect.element(ask()).toBeDisabled();
    await expect.element(page.getByText(copy.askFixed)).toBeVisible();
    await expect.element(page.getByRole("link", { name: mailingsCopy.mailingPages.newAsk })).not.toBeInTheDocument();
    await expect.element(page.getByText(copy.notDeletable)).toBeVisible();
    await expect.element(page.getByRole("button", { name: copy.delete })).not.toBeInTheDocument();
    await page.getByRole("button", { name: copy.save }).click();
    await vi.waitFor(() => expect(save).toHaveBeenCalled());
    expect(save.mock.calls[0][0].get("ask")).toBe(exampleWrittenCampaign.ask);
  });

  it("keeps no ask as none, for one with letters and no ask", async () => {
    const { save } = await renderForm({ ...exampleWrittenCampaign, ask: null });
    await page.getByRole("button", { name: copy.save }).click();
    await vi.waitFor(() => expect(save).toHaveBeenCalled());
    expect(save.mock.calls[0][0].get("ask")).toBe("");
  });
});
