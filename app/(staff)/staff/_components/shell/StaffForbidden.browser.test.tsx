import { expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import StaffForbidden from "./StaffForbidden";
import { shellCopy } from "./copy";

const copy = shellCopy.forbidden;

it("names the part someone can't open and its section, and links to email each admin about it", async () => {
  await render(<StaffForbidden part="supporters/people" admins={["jane.smith@pauseai.uk", "admin@pauseai.uk"]} />);
  await expect.element(page.getByRole("heading", { name: copy.title("Supporters") })).toBeVisible();
  await expect.element(page.getByText(copy.words("Supporters", "Supporters"))).toBeVisible();
  const links = page.getByRole("link").elements();
  expect(links.map((link) => link.getAttribute("href"))).toEqual([
    `mailto:jane.smith@pauseai.uk?subject=${encodeURIComponent(copy.subject("Supporters"))}`,
    `mailto:admin@pauseai.uk?subject=${encodeURIComponent(copy.subject("Supporters"))}`,
  ]);
});
