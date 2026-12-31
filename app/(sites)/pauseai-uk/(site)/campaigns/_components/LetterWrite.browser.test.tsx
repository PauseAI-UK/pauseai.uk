import { partWords, unmarked } from "@/lib/marked";
import { CONTROLAI_LETTER_ASK } from "@/lib/asks/asks";
import { afterEach, describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { copy } from "@/lib/content/pauseai-uk/email-your-mp";
import { exampleCampaigns } from "./campaigns.examples";
import { saveDraft, saveLookup } from "./draft.client";
import { exampleLetters, exampleLookup, exampleMp } from "./draft.examples";
import LetterWrite, { ChangeDetails } from "./LetterWrite";

const [letterToPm, bill] = exampleCampaigns;
const toPm = exampleLetters[letterToPm.slug];
const toBill = exampleLetters[bill.slug];
const MP = exampleMp;
const LOOKUP = exampleLookup;

afterEach(() => sessionStorage.clear());

const editor = () => page.getByRole("textbox", { name: copy.form.letterLabel, exact: true });

describe("LetterWrite", () => {
  it("shows the MP found, and the campaign's letter to them, from the sender", async () => {
    saveLookup(LOOKUP);
    await render(<LetterWrite campaign={letterToPm} letter={toPm} />);
    await expect.element(page.getByRole("heading", { name: "Polly Placeholder" })).toBeVisible();
    await expect.element(page.getByText(MP.email)).toBeVisible();
    await expect.element(page.getByLabelText(copy.form.subjectLabel)).toHaveValue(toPm.subject);
    await expect.element(editor().getByText("Dear Ms Placeholder,")).toBeVisible();
    await expect.element(page.getByText("1 High St", { exact: false })).toHaveTextContent("1 High StSW1A 1AA");
    // No link gave an email, so it's theirs to type.
    await expect.element(page.getByLabelText(copy.form.emailLabel)).toHaveValue("");
  });

  it("starts the email with the one a link gave, as the lookup kept it", async () => {
    saveLookup({ ...LOOKUP, email: "jane@example.com" });
    await render(<LetterWrite campaign={letterToPm} letter={toPm} />);
    await expect.element(page.getByLabelText(copy.form.emailLabel)).toHaveValue("jane@example.com");
  });

  it("links back above the heading to the campaign's form, to change the details, once the MP's been found", async () => {
    saveLookup({ ...LOOKUP, campaign: bill.slug });
    const found = await render(<ChangeDetails campaign={bill} />);
    await expect
      .element(page.getByRole("link", { name: copy.write.changeDetails }))
      .toHaveAttribute("href", `/campaigns/${bill.slug}#email-your-mp`);
    await found.unmount();
    sessionStorage.clear();

    // A draft is enough, as the letter page carries on with it.
    saveDraft({
      ...LOOKUP,
      campaign: bill.slug,
      email: "",
      subject: "",
      letter: { type: "doc", content: [] },
      draftHash: "0badcafe",
      nickname: "",
    });
    const drafted = await render(<ChangeDetails campaign={bill} />);
    await expect.element(page.getByRole("link", { name: copy.write.changeDetails })).toBeVisible();
    await drafted.unmount();
    sessionStorage.clear();
  });

  it("leaves the link out before the MP's been found for this campaign", async () => {
    saveLookup({ ...LOOKUP, campaign: letterToPm.slug });
    const { container } = await render(<ChangeDetails campaign={bill} />);
    await expect.element(page.getByRole("link", { name: copy.write.changeDetails })).not.toBeInTheDocument();
    expect(container.textContent).toBe("");
  });

  it("says so above the bill's letter when the MP signed ControlAI's letter, with the letter's part for them, and nowhere else", async () => {
    // The lookup tells the form the conditions the MP meets that a letter has a part for.
    const meets = [`${CONTROLAI_LETTER_ASK}:signed`];
    saveLookup({ ...LOOKUP, campaign: bill.slug, statuses: { [CONTROLAI_LETTER_ASK]: "signed" }, meets });
    const signed = await render(<LetterWrite campaign={bill} letter={toBill} />);
    await expect.element(page.getByText(unmarked(copy.sobelBill.signedNote))).toBeVisible();
    await expect
      .element(page.getByRole("link", { name: partWords(copy.sobelBill.signedNote, "letter") }))
      .toHaveAttribute("href", "https://controlai.org/uk-pm-letter");
    await expect.element(editor().getByText("Thank you for signing.")).toBeVisible();
    await signed.unmount();

    saveLookup({ ...LOOKUP, campaign: bill.slug });
    const unsigned = await render(<LetterWrite campaign={bill} letter={toBill} />);
    await expect.element(editor()).toBeVisible();
    await expect.element(page.getByText(unmarked(copy.sobelBill.signedNote))).not.toBeInTheDocument();
    await expect.element(editor().getByText("Thank you for signing.")).not.toBeInTheDocument();
    await unsigned.unmount();

    saveLookup({ ...LOOKUP, statuses: { [CONTROLAI_LETTER_ASK]: "signed" } });
    await render(<LetterWrite campaign={letterToPm} letter={toPm} />);
    await expect.element(editor()).toBeVisible();
    await expect.element(page.getByText(unmarked(copy.sobelBill.signedNote))).not.toBeInTheDocument();
  });

  it("carries on with the draft, coming back from the preview", async () => {
    saveLookup(LOOKUP);
    saveDraft({
      ...LOOKUP,
      email: "jane@example.com",
      address: "1 High St",
      subject: "Kept subject",
      letter: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Kept letter" }] }] },
      draftHash: "0badcafe",
      nickname: "",
    });
    await render(<LetterWrite campaign={letterToPm} letter={toPm} />);
    await expect.element(page.getByLabelText(copy.form.subjectLabel)).toHaveValue("Kept subject");
    await expect.element(editor().getByText("Kept letter")).toBeVisible();
  });

  it("says to find the MP first, without a lookup for this campaign, and links to the form", async () => {
    saveLookup({ ...LOOKUP, campaign: bill.slug });
    await render(<LetterWrite campaign={letterToPm} letter={toPm} />);
    await expect.element(page.getByText(copy.write.none)).toBeVisible();
    await expect
      .element(page.getByRole("link", { name: copy.preview.backToForm }))
      .toHaveAttribute("href", `/campaigns/${letterToPm.slug}#email-your-mp`);
    await expect.element(page.getByLabelText(copy.form.subjectLabel)).not.toBeInTheDocument();
  });

  it("says the campaign isn't open yet, before staff have published its letter", async () => {
    saveLookup(LOOKUP);
    await render(<LetterWrite campaign={letterToPm} letter={null} />);
    await expect.element(page.getByText(copy.write.notOpen)).toBeVisible();
    await expect.element(page.getByLabelText(copy.form.subjectLabel)).not.toBeInTheDocument();
  });
});
