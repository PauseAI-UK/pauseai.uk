import { staffHref } from "@/lib/staff-links";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import DatedRows, { DatedRow, RowGroup, RowTitle, StandingSentence } from "./DatedRows";

describe("DatedRows", () => {
  it("lays out a group under its heading, which names it, and one with no heading as rows alone", async () => {
    await render(
      <DatedRows>
        <RowGroup>
          <DatedRow when="No letters yet" standing={null}>
            <RowTitle href={staffHref.campaign("stop")}>Stop the race</RowTitle>
          </DatedRow>
        </RowGroup>
        <RowGroup id="october" heading="October 2026">
          <DatedRow when="22 Oct" standing={<StandingSentence tone="red">Stopped</StandingSentence>}>
            <RowTitle href={staffHref.mailing(1)}>An invitation</RowTitle>
            <span>PauseAI UK</span>
          </DatedRow>
        </RowGroup>
      </DatedRows>,
    );
    const month = page.getByRole("region", { name: "October 2026" });
    await expect.element(month.getByRole("listitem")).toHaveTextContent("22 OctAn invitationPauseAI UKStopped");
    await expect
      .element(month.getByRole("link", { name: "An invitation" }))
      .toHaveAttribute("href", staffHref.mailing(1));
    // The row with no heading is in no region.
    await expect.element(page.getByRole("link", { name: "Stop the race" })).toBeVisible();
    expect(document.querySelectorAll("section")).toHaveLength(1);
    expect(document.querySelectorAll("ul")).toHaveLength(2);
  });

  it("puts a title after its mark and before its note", async () => {
    const { container } = await render(
      <RowTitle href={staffHref.broadcast(2)} mark={<span>M</span>} after={<span>two variants</span>}>
        Come to the march
      </RowTitle>,
    );
    expect(container.textContent).toBe("MCome to the march two variants");
  });

  it("gives a sentence a dot in its tone's colour, and none with no tone", async () => {
    const dotted = await render(<StandingSentence tone="blue">Scheduled</StandingSentence>);
    expect(document.querySelector("i")!.getAttribute("data-tone")).toBe("blue");
    await dotted.unmount();
    await render(<StandingSentence>Sending</StandingSentence>);
    await expect.element(page.getByText("Sending")).toBeVisible();
    expect(document.querySelector("i")).toBeNull();
  });
});
