import { expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { navigation } from "@/tests/browser/navigation";
import StaffForbidden from "./StaffForbidden";
import { shellCopy } from "./copy";

const copy = shellCopy.forbidden;

it("names the part of the address someone can't open and its section, and links to email each admin about it", async () => {
  navigation.pathname = "/staff/supporters/people/7";
  await render(<StaffForbidden admins={["jane.smith@pauseai.uk", "admin@pauseai.uk"]} />);
  await expect.element(page.getByRole("heading", { name: copy.title("Supporters") })).toBeVisible();
  await expect.element(page.getByText(copy.words("Supporters", "Supporters"))).toBeVisible();
  const links = page.getByRole("link").elements();
  expect(links.map((link) => link.getAttribute("href"))).toEqual([
    `mailto:jane.smith@pauseai.uk?subject=${encodeURIComponent(copy.subject("Supporters"))}`,
    `mailto:admin@pauseai.uk?subject=${encodeURIComponent(copy.subject("Supporters"))}`,
  ]);
});

it("says only that they can't open the page when its address is in no part", async () => {
  navigation.pathname = "/staff/api/dev-nights";
  await render(<StaffForbidden admins={["admin@pauseai.uk"]} />);
  await expect.element(page.getByRole("heading", { name: copy.anyTitle })).toBeVisible();
  await expect.element(page.getByText(copy.anyWords)).toBeVisible();
  await expect
    .element(page.getByRole("link"))
    .toHaveAttribute("href", `mailto:admin@pauseai.uk?subject=${encodeURIComponent(copy.anySubject)}`);
});
