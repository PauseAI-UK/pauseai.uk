import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import ConferencesList, { conferenceHref } from "./ConferencesList";
import { exampleConferences } from "./Conference.examples";
import { conferencesCopy } from "./copy";

const copy = conferencesCopy.conferences;
const cells = (name: string) =>
  [
    ...[...document.querySelectorAll("tbody tr")].find((tr) => tr.textContent!.includes(name))!.querySelectorAll("td"),
  ].map((td) => td.textContent);

describe("ConferencesList", () => {
  it("lists each conference: the days its events span, its name leading to its page, and how many events", async () => {
    await render(<ConferencesList conferences={exampleConferences} />);
    await expect.element(page.getByText(copy.total(2))).toBeVisible();
    expect(cells("PauseCon 2027")).toEqual(["27 Feb – 28 Feb 2027", "PauseCon 2027", "3"]);
    await expect
      .element(page.getByRole("link", { name: "PauseCon 2027" }))
      .toHaveAttribute("href", "/staff/conferences/pausecon-2027");
    // One with no events yet says so where its days would be.
    expect(cells("PauseCon 2028")).toEqual([copy.noEvents, "PauseCon 2028", "0"]);
  });

  it("keeps its frame with none, saying so", async () => {
    await render(<ConferencesList conferences={[]} />);
    await expect.element(page.getByText(copy.total(0))).toBeVisible();
    await expect.element(page.getByText(copy.none)).toBeVisible();
  });

  it("names a conference's page by its slug", () => {
    expect(conferenceHref("pausecon-2027")).toBe("/staff/conferences/pausecon-2027");
  });
});
