import { afterEach, describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { PAUSEAI_UK_ORGANISATION, ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { useOrganisation } from "./Organisation";
import StaffShell, { OrganisationPages } from "./StaffShell";

function Name() {
  return <a href="#x">{useOrganisation().name}</a>;
}

const jsonLd = () => document.querySelector('script[type="application/ld+json"]');

afterEach(() => document.body.removeAttribute("data-no-analytics"));

describe("OrganisationPages", () => {
  it("names the organisation around its pages, for its accent, and says whether the sidebar is folded", async () => {
    await render(
      <OrganisationPages organisation={ALLIANCE_ORGANISATION} fold="folded">
        <Name />
      </OrganisationPages>,
    );
    const link = page.getByRole("link", { name: "Safe AI Alliance US" });
    await expect.element(link).toBeVisible();
    const box = link.element().parentElement!;
    expect(box.dataset).toMatchObject({ organisation: "safeai-us", staffNav: "folded" });
    // Its accent, the blue of its logo, where PauseAI UK's pages keep the site's.
    const accent = (el: Element) => getComputedStyle(el).getPropertyValue("--accent").trim();
    expect(accent(link.element())).toBe("#2119ff");
    expect(accent(document.documentElement)).toBe("#e57226");
  });
});

describe("StaffShell", () => {
  it("turns analytics off, and puts PauseAI UK's pages in what its public pages have around them, for the cookie consent", async () => {
    await render(
      <StaffShell organisation={PAUSEAI_UK_ORGANISATION} analytics={false} fold="open">
        <Name />
      </StaffShell>,
    );
    await expect.element(page.getByRole("link", { name: "PauseAI UK" })).toBeVisible();
    expect(document.body.hasAttribute("data-no-analytics")).toBe(true);
    expect(jsonLd()).not.toBeNull();
  });

  it("puts nothing of PauseAI UK's around the pages of an organisation whose country asks no consent", async () => {
    await render(
      <StaffShell organisation={ALLIANCE_ORGANISATION} analytics={false}>
        <Name />
      </StaffShell>,
    );
    await expect.element(page.getByRole("link", { name: "Safe AI Alliance US" })).toBeVisible();
    expect(document.body.hasAttribute("data-no-analytics")).toBe(true);
    expect(jsonLd()).toBeNull();
  });
});
