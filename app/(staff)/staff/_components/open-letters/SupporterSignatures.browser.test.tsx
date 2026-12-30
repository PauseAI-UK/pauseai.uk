import { expect, it } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { DEFAULT_ORGANISATION } from "@/lib/organisations";
import SupporterSignatures from "./SupporterSignatures";
import { exampleSignatures } from "./SupporterSignatures.examples";
import { openLettersCopy as copy } from "./copy";

it("lists the letters a supporter signed, and whether their name shows", async () => {
  await render(<SupporterSignatures organisation={DEFAULT_ORGANISATION} signatures={exampleSignatures} />);
  await expect.element(page.getByText("Newnham")).toBeVisible();
  await expect.element(page.getByText(copy.shown, { exact: true })).toBeVisible();
  await expect.element(page.getByText(copy.noCollege, { exact: true })).toBeVisible();
  await expect.element(page.getByText(copy.notShown, { exact: true })).toBeVisible();
});

it("shows nothing for a supporter who signed none", async () => {
  const { container } = await render(<SupporterSignatures organisation={DEFAULT_ORGANISATION} signatures={[]} />);
  expect(container.textContent).toBe("");
});
