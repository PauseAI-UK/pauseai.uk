import { staffHref } from "@/lib/staff-links";
import { expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { navigation } from "@/tests/browser/navigation";
import StaffForbidden from "./StaffForbidden";
import { shellCopy } from "./copy";

const copy = shellCopy.forbidden;
const nav = shellCopy.nav;

it("names the permission the address's part needs, once where it's named as its section, and has a button to email each admin", async () => {
  navigation.pathname = staffHref.supporter(7);
  await render(<StaffForbidden admins={["jane.smith@pauseai.uk", "admin@pauseai.uk"]} />);
  await expect.element(page.getByRole("heading", { name: copy.title })).toBeVisible();
  await expect
    .element(page.getByRole("status"))
    .toHaveTextContent(copy.words(copy.alone(nav.parts["supporters/people"])));
  const subject = encodeURIComponent(copy.subject(nav.parts["supporters/people"]));
  await expect
    .element(page.getByRole("link", { name: copy.email("jane.smith@pauseai.uk") }))
    .toHaveAttribute("href", `mailto:jane.smith@pauseai.uk?subject=${subject}`);
  await expect
    .element(page.getByRole("link", { name: copy.email("admin@pauseai.uk") }))
    .toHaveAttribute("href", `mailto:admin@pauseai.uk?subject=${subject}`);
});

it("names a part with its section where they differ", async () => {
  navigation.pathname = staffHref.supporterLetter(3);
  await render(<StaffForbidden admins={["admin@pauseai.uk"]} />);
  const where = copy.within(nav.parts["supporters/campaigns"], nav.sections.supporters);
  await expect.element(page.getByRole("status")).toHaveTextContent(copy.words(where));
});

it("names no part when its address is in none", async () => {
  navigation.pathname = "/staff/api/dev-nights";
  await render(<StaffForbidden admins={["admin@pauseai.uk"]} />);
  await expect.element(page.getByRole("status")).toHaveTextContent(copy.anyWords);
  await expect
    .element(page.getByRole("link", { name: copy.email("admin@pauseai.uk") }))
    .toHaveAttribute("href", `mailto:admin@pauseai.uk?subject=${encodeURIComponent(copy.anySubject)}`);
});
