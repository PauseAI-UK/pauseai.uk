import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { marchPlaceNames, marchPlacesCopy } from "@/lib/content/march-places";
import { placesAt } from "@/lib/events/march-places";
import { ALLIANCE_ORGANISATION, PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { m } from "./classes";
import SignupWhere from "./SignupWhere";

const button = (name: string) => page.getByRole("link", { name: new RegExp(`^${name}`) });
const { register, tellMe, newTab } = marchPlacesCopy;

describe("SignupWhere", () => {
  it.each([PAUSEAI_UK_ORGANISATION, ALLIANCE_ORGANISATION])(
    "asks where they'll march on $name's page, each button saying what it does, and in a new tab for the other site's",
    async (here) => {
      await render(<SignupWhere here={here} />);
      await expect.element(page.getByRole("group", { name: marchPlacesCopy.where })).toBeVisible();
      for (const { id, hasMarch, away, href } of placesAt(here)) {
        const link = button(marchPlaceNames[id]);
        await expect
          .element(link)
          .toHaveAccessibleName(
            [marchPlaceNames[id], hasMarch ? register : tellMe, away && newTab].filter(Boolean).join(" "),
          );
        await expect.element(link).toHaveAttribute("href", href);
        expect(link.element().getAttribute("target")).toBe(away ? "_blank" : null);
      }
    },
  );

  it("fills the site's own march alone, all one size, and each keeps its words' colour under the pointer", async () => {
    await render(
      <div className={m("frame")}>
        <SignupWhere here={PAUSEAI_UK_ORGANISATION} />
      </div>,
    );
    const places = ["london", "san-francisco", "elsewhere"] as const;
    const look = (id: (typeof places)[number]) => getComputedStyle(button(marchPlaceNames[id]).element());
    expect(look("london").backgroundColor).toBe("rgb(255, 148, 22)");
    for (const id of ["san-francisco", "elsewhere"] as const) {
      expect(look(id).borderTopColor).toBe("rgb(255, 255, 255)");
      await button(marchPlaceNames[id]).hover();
      expect(look(id).color).toBe("rgb(255, 255, 255)");
    }
    const sizes = places.map((id) => button(marchPlaceNames[id]).element().getBoundingClientRect());
    expect(new Set(sizes.map(({ width, height }) => `${Math.round(width)} ${Math.round(height)}`)).size).toBe(1);
    expect(sizes[0].height).toBeGreaterThanOrEqual(44);
  });

  it("says which was chosen, of those signed up for on its page", async () => {
    const chose = vi.fn();
    await render(<SignupWhere here={ALLIANCE_ORGANISATION} onChoose={chose} />);
    await button(marchPlaceNames.elsewhere).click();
    await button(marchPlaceNames["san-francisco"]).click();
    expect(chose.mock.calls).toEqual([["elsewhere"], ["san-francisco"]]);
    window.history.replaceState(null, "", window.location.pathname);
  });
});
