import { staffHref } from "@/lib/staff-links";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import Page from "./Page";
import { shellCopy } from "../shell/copy";

/** The trail's steps, as their words. */
const steps = () =>
  page
    .getByRole("navigation", { name: staffVocabulary.breadcrumb })
    .getByRole("listitem")
    .elements()
    .map((step) => step.textContent);

describe("Page", () => {
  it("says which kind of page it is, with no trail on a page the navigation leads to", async () => {
    const { container } = await render(
      <Page kind="list">
        <h1>Supporters</h1>
      </Page>,
    );
    expect(container.firstElementChild!.getAttribute("data-page-kind")).toBe("list");
    expect(page.getByRole("navigation").query()).toBeNull();
    // The page's first thing starts at its top.
    expect(getComputedStyle(page.getByRole("heading").element()).marginTop).toBe("0px");
  });

  it("starts a page under one of the navigation's with the trail to it, from the navigation's own name", async () => {
    await render(
      <Page kind="record" under="supporters/people" here="Jane Smith">
        <h1>Jane Smith</h1>
      </Page>,
    );
    expect(steps()).toEqual([shellCopy.nav.parts["supporters/people"], "Jane Smith"]);
    await expect
      .element(page.getByRole("link", { name: shellCopy.nav.parts["supporters/people"] }))
      .toHaveAttribute("href", staffHref.supporters);
  });

  it("puts the pages it's reached through between the two", async () => {
    await render(
      <Page
        kind="form"
        under="supporters/people"
        via={[{ href: staffHref.supporter(7), label: "Jane Smith" }]}
        here="Erase"
      >
        <h1>Erase Jane Smith</h1>
      </Page>,
    );
    expect(steps()).toEqual([shellCopy.nav.parts["supporters/people"], "Jane Smith", "Erase"]);
    await expect
      .element(page.getByRole("link", { name: "Jane Smith" }))
      .toHaveAttribute("href", staffHref.supporter(7));
  });

  it("puts the strips of what waits there under its head, before the rest", async () => {
    const { container } = await render(
      <Page kind="list" head={<h1>Mailings</h1>} strips={<p>Replies to check</p>}>
        <table />
      </Page>,
    );
    expect([...container.firstElementChild!.children].map((child) => child.tagName)).toEqual(["H1", "P", "TABLE"]);
  });

  it("puts what's in its corner at the trail's right, on the trail's line", async () => {
    await render(
      <Page kind="record" under="supporters/broadcasts" here="Leafleting" corner={<button type="button">Watch</button>}>
        <h1>Leafleting</h1>
      </Page>,
    );
    const trail = page.getByRole("navigation").element().getBoundingClientRect();
    const corner = page.getByRole("button", { name: "Watch" }).element().getBoundingClientRect();
    expect(corner.left).toBeGreaterThan(trail.right);
    expect(Math.abs(corner.top + corner.height / 2 - (trail.top + trail.height / 2))).toBeLessThan(4);
  });
});
