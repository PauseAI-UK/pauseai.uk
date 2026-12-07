import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { conferencesCopy } from "./copy";
import { Decide, Decisions } from "./Decide";

const copy = conferencesCopy.review;
const done = async () => ({ ok: true as const });

describe("Decide", () => {
  it("says at the top of the review that a place is approved, and Luma has emailed them", async () => {
    await render(
      <Decisions>
        <Decide name="Priya Patel" what="place" fields={{ guest: "gst-priya" }} decide={done} />
      </Decisions>,
    );
    await page.getByRole("button", { name: copy.decide.approved }).click();
    await expect.element(page.getByRole("status")).toHaveTextContent(copy.decided.place.approved("Priya Patel"));
  });

  it("sends outside a review too, with nowhere to say so", async () => {
    await render(<Decide name="Tom Brown" what="bed" fields={{ signup: 3 }} decide={done} />);
    await page.getByRole("button", { name: copy.decide.declined }).click();
    await expect.element(page.getByRole("button", { name: copy.decide.declined })).toBeEnabled();
    expect(page.getByRole("status").query()).toBeNull();
  });
});
